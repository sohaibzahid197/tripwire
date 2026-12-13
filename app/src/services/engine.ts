import type { Decision, Observation, Tripwire } from '../domain/types';
import { evaluate, formatDate, type Evaluation } from '../domain/evaluate';
import { addHistory, applyEvaluations } from '../domain/health';
import { AppError, type ProductClient } from '../adapters/http';
import { getDecision, getPageVersion, pageUrl, searchDecisionPages } from '../adapters/confluence';
import { countJql, createIssue, fetchIssues, isIssueOpen, linkIssues, pickIssueType } from '../adapters/jira';
import { DecisionService, targetOf, today, type Deps } from './decisions';

export type CheckResult = { pageId: string; health: Decision['health']; newlyTripped: number; revisitIssueKey?: string; error?: string };
export type RunSummary = { checked: number; tripped: number; revisits: number; errors: number; next: number | null };

const PENDING = 'pending:';
const STALE_MS = 10 * 60 * 1000;

/** A claim whose run died (timeout, crash) must not block Revisit items forever. */
export function claimIsStale(claim: string, now: Date): boolean {
  const ts = Number(claim.split(':')[2]);
  return !Number.isFinite(ts) || now.getTime() - ts > STALE_MS;
}

/** Gather observations for every tripwire of the decisions, batching issue fetches. */
export async function observeAll(client: ProductClient, tripwires: Tripwire[]): Promise<Map<string, Observation>> {
  const out = new Map<string, Observation>();
  const keys = tripwires.flatMap((t) => (t.kind === 'issue_date' || t.kind === 'issue_status' ? [t.params.issueKey] : []));
  const issues = keys.length ? await fetchIssues(client, keys) : new Map();
  const counts = new Map<string, Observation>();
  for (const t of tripwires) {
    switch (t.kind) {
      case 'issue_date':
      case 'issue_status':
        out.set(t.id, issues.get(t.params.issueKey) ?? { kind: 'issue', found: false, reason: 'not_found' });
        break;
      case 'jql_count': {
        if (!counts.has(t.params.jql)) counts.set(t.params.jql, await countJql(client, t.params.jql));
        out.set(t.id, counts.get(t.params.jql)!);
        break;
      }
      case 'review_date':
        out.set(t.id, { kind: 'none' });
        break;
      case 'page_changed':
        out.set(t.id, await getPageVersion(client, t.params.pageId));
    }
  }
  return out;
}

export class EngineService {
  private decisions: DecisionService;
  constructor(private deps: Deps) {
    this.decisions = new DecisionService(deps);
  }

  /** Check one decision now: evaluate, save evidence, ensure a Revisit item when at risk. */
  async checkDecision(pageId: string): Promise<CheckResult> {
    const stored = await getDecision(this.deps.app, pageId);
    if (!stored) throw new AppError('not_found', 'No decision on this page yet');
    // Only read data someone added through Tripwire (with their own access checked), never targets
    // written straight into the page property. Pages from before this check are pinned on first run.
    let allowed: string[] | undefined;
    if (this.deps.targets) {
      allowed = await this.deps.targets.get(pageId);
      if (!allowed) {
        allowed = stored.decision.tripwires.map(targetOf).filter((x): x is string => !!x);
        await this.deps.targets.set(pageId, allowed);
      }
    }
    const isAllowed = (t: Tripwire) => {
      const target = targetOf(t);
      return !allowed || !target || allowed.includes(target);
    };
    const startedAt = this.deps.now().getTime();
    const obs = await observeAll(this.deps.app, stored.decision.tripwires.filter(isAllowed));
    const now = this.deps.now();
    const day = today(now);
    let newly: Tripwire[] = [];
    const saved = await this.decisions.mutate(pageId, (d) => {
      // A person responded while we were reading: these values may be older than their response.
      if (d.history.some((h) => (h.type === 'reaffirmed' || h.type === 'revised') && Date.parse(h.at) > startedAt)) return d;
      const results = new Map<string, Evaluation>();
      for (const t of d.tripwires) {
        if (!isAllowed(t)) {
          results.set(t.id, { state: 'unknown', value: null, label: "Can't check", message: 'This assumption was not added through Tripwire. Remove it and add it again.' });
          continue;
        }
        const o = obs.get(t.id);
        if (o) results.set(t.id, evaluate(t, o, day));
      }
      const r = applyEvaluations(d, results, now.toISOString());
      newly = r.newlyTripped;
      return { ...r.decision, lastError: undefined };
    });
    let decision = saved;
    if (decision.health === 'at_risk') decision = await this.ensureRevisit(decision);
    return { pageId, health: decision.health, newlyTripped: newly.length, revisitIssueKey: decision.revisitIssueKey };
  }

  /**
   * Create exactly one open "Revisit" Jira item for an at-risk decision.
   * Claims the slot first with a conflict-safe write so two concurrent runs can't both create.
   */
  async ensureRevisit(d: Decision): Promise<Decision> {
    const app = this.deps.app;
    if (d.revisitIssueKey?.startsWith(PENDING) && !claimIsStale(d.revisitIssueKey, this.deps.now())) return d; // another run is creating it
    if (d.revisitIssueKey && !d.revisitIssueKey.startsWith(PENDING) && (await this.decisions.isOwnRevisit(d))) {
      // Still open, or unreadable right now (403/5xx): never duplicate. Only replace a done or deleted item.
      const open = await isIssueOpen(app, d.revisitIssueKey).catch(() => true);
      if (open === true) return d;
    }
    const claim = `${PENDING}${this.deps.newId()}:${this.deps.now().getTime()}`;
    const seen = d.revisitIssueKey;
    const claimed = await this.decisions.mutate(d.pageId, (x) => (x.revisitIssueKey === seen ? { ...x, revisitIssueKey: claim } : x));
    if (claimed.revisitIssueKey !== claim) return claimed; // someone else is handling it

    const tripped = claimed.tripwires.filter((t) => t.state === 'tripped');
    const issueKeys = claimed.tripwires.flatMap((t) => (t.kind === 'issue_date' || t.kind === 'issue_status' ? [t.params.issueKey] : []));
    const trippedKeys = tripped.flatMap((t) => (t.kind === 'issue_date' || t.kind === 'issue_status' ? [t.params.issueKey] : []));
    const projectKey = (trippedKeys[0] ?? issueKeys[0])?.split('-')[0];
    const release = (detail: string, key?: string) =>
      this.decisions.mutate(d.pageId, (x) => {
        if (x.revisitIssueKey !== claim) return x;
        const next: Decision = { ...x, revisitIssueKey: key };
        if (!key) delete next.revisitIssueKey;
        return key
          ? { ...next, history: addHistory(x.history, { at: this.deps.now().toISOString(), by: 'system', type: 'revisit_created', detail }) }
          : { ...next, lastError: detail };
      });

    // A stale claim may mean an earlier run created the item but couldn't save it: adopt it, don't duplicate.
    if (seen?.startsWith(PENDING)) {
      const prior = await this.deps.revisits?.get(d.pageId).catch(() => undefined);
      if (prior && prior !== d.revisitIssueKey && (await isIssueOpen(app, prior).catch(() => null)) === true)
        return release(`Recorded ${prior} for the owner to revisit this decision`, prior);
    }
    if (!projectKey) return release('No Jira project to create a Revisit item in (add a Jira-based assumption)');
    try {
      const typeId = await pickIssueType(app, projectKey);
      if (!typeId) return release(`Can't create work items in ${projectKey}`);
      const url = await pageUrl(app, d.pageId);
      const key = await createIssue(app, {
        projectKey,
        issueTypeId: typeId,
        summary: `Revisit: ${claimed.title}`.slice(0, 250),
        description: revisitDescription(claimed, tripped, url),
        assigneeId: claimed.ownerId,
      });
      // The item exists now: always record it, even if the follow-up steps fail.
      try {
        await this.deps.revisits?.set(d.pageId, key);
        for (const k of new Set(trippedKeys)) await linkIssues(app, key, k);
      } catch (e) {
        console.warn('tripwire: revisit follow-up failed', e instanceof AppError ? e.code : (e as Error)?.name);
      }
      return release(`Created ${key} for the owner to revisit this decision`, key);
    } catch (e) {
      const msg = e instanceof AppError ? e.userMessage : "Couldn't create the Revisit item";
      return release(msg);
    }
  }

  /** Check every decision page, oldest created first, until the time budget runs out. */
  async runAll(opts: { start?: number; budgetMs?: number } = {}): Promise<RunSummary> {
    const started = Date.now();
    const budget = opts.budgetMs ?? 20_000;
    const sum: RunSummary = { checked: 0, tripped: 0, revisits: 0, errors: 0, next: null };
    let start = opts.start ?? 0;
    const failed: string[] = [];
    const report = () => {
      if (failed.length) console.warn(`tripwire: ${failed.length} checks failed this run`, failed.slice(0, 5).join(' '));
    };
    for (;;) {
      let found: Awaited<ReturnType<typeof searchDecisionPages>>;
      try {
        found = await searchDecisionPages(this.deps.app, { start, limit: 25, order: 'created' });
      } catch (e) {
        sum.errors++;
        sum.next = start; // resume here next hour
        console.warn('tripwire: decision search failed', e instanceof AppError ? e.code : (e as Error)?.name);
        report();
        return sum;
      }
      const { pages, next } = found;
      for (const p of pages) {
        if (Date.now() - started > budget) {
          sum.next = start;
          report();
          return sum;
        }
        try {
          const r = await this.checkDecision(p.id);
          sum.checked++;
          sum.tripped += r.newlyTripped;
          if (r.newlyTripped && r.revisitIssueKey) sum.revisits++;
        } catch (e) {
          if (e instanceof AppError && e.code === 'not_found') {
            start++;
            continue; // not a Tripwire decision (e.g. an old prototype page)
          }
          sum.errors++;
          failed.push(`${p.id}:${e instanceof AppError ? e.code : (e as Error)?.name}`);
        }
        start++;
      }
      if (next === null) {
        report();
        return sum;
      }
      start = next;
    }
  }
}

/** Jira description (ADF) with the evidence and a link back to the decision page. */
export function revisitDescription(d: Decision, tripped: Tripwire[], url: string | null): unknown {
  const text = (t: string, link?: string) => ({ type: 'text', text: t, ...(link ? { marks: [{ type: 'link', attrs: { href: link } }] } : {}) });
  const para = (...c: unknown[]) => ({ type: 'paragraph', content: c });
  return {
    type: 'doc',
    version: 1,
    content: [
      para(text(`An assumption behind the decision "${d.title}" (decided ${formatDate(d.decidedOn)}) no longer holds. Please reaffirm, revise or supersede it.`)),
      {
        type: 'bulletList',
        content: tripped.map((t) => ({
          type: 'listItem',
          content: [para(text(`${t.statement}: ${t.message ?? t.last?.label ?? 'tripped'}${t.trippedAt ? ` (detected ${t.trippedAt.slice(0, 16).replace('T', ' ')} UTC)` : ''}`))],
        })),
      },
      para(url ? text('Open the decision', url) : text(`Decision page id ${d.pageId}`)),
    ],
  };
}
