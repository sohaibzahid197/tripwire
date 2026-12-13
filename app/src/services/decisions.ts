import type { Decision, Observation, Tripwire, TripwireSpec } from '../domain/types';
import { evaluate, type Evaluation } from '../domain/evaluate';
import { addHistory, deriveHealth, respond, type Response, type ResponseInput } from '../domain/health';
import { validateDecisionFields, validateTripwire } from '../domain/validate';
import { AppError, type ProductClient } from '../adapters/http';
import { getDecision, getLabels, getPageVersion, isConflict, putDecision, syncLabels, type StoredDecision } from '../adapters/confluence';
import { addComment, countJql, getIssueFacts, fetchIssues, transitionToDone, upsertIssueLink } from '../adapters/jira';

/** Revisit item keys the app itself created, per page (Forge storage, not the page property). */
export type RevisitStore = { get(pageId: string): Promise<string | undefined>; set(pageId: string, key: string): Promise<void> };

/** Data targets (issue, JQL, page) added through Tripwire, kept in app storage that page editors can't write. */
export type TargetStore = { get(pageId: string): Promise<string[] | undefined>; set(pageId: string, targets: string[]): Promise<void> };

/** What a tripwire reads, or null when it reads nothing (review date). */
export function targetOf(spec: TripwireSpec): string | null {
  switch (spec.kind) {
    case 'issue_date':
    case 'issue_status':
      return `issue:${spec.params.issueKey}`;
    case 'jql_count':
      return `jql:${spec.params.jql}`;
    case 'page_changed':
      return `page:${spec.params.pageId}`;
    default:
      return null;
  }
}

export type Deps = {
  revisits?: RevisitStore;
  targets?: TargetStore;
  app: ProductClient; // asApp(): storage writes, evaluation
  now: () => Date;
  newId: () => string;
};

export const today = (d: Date): string => d.toISOString().slice(0, 10);

export function issueKeysOf(d: Pick<Decision, 'tripwires'>): Map<string, string[]> {
  const byKey = new Map<string, string[]>();
  for (const t of d.tripwires) {
    if (t.kind === 'issue_date' || t.kind === 'issue_status') {
      byKey.set(t.params.issueKey, [...(byKey.get(t.params.issueKey) ?? []), t.id]);
    }
  }
  return byKey;
}

/** Fetch the facts needed to evaluate one tripwire spec. */
export async function observe(client: ProductClient, spec: TripwireSpec): Promise<Observation> {
  switch (spec.kind) {
    case 'issue_date':
    case 'issue_status': {
      const m = await fetchIssues(client, [spec.params.issueKey]);
      return m.get(spec.params.issueKey) ?? { kind: 'issue', found: false, reason: 'not_found' };
    }
    case 'jql_count':
      return countJql(client, spec.params.jql);
    case 'review_date':
      return { kind: 'none' };
    case 'page_changed':
      return getPageVersion(client, spec.params.pageId);
  }
}

export class DecisionService {
  constructor(private deps: Deps) {}

  async load(pageId: string): Promise<Decision | null> {
    return (await getDecision(this.deps.app, pageId))?.decision ?? null;
  }

  /** Preview what a tripwire would say right now, without saving. */
  async preview(spec: TripwireSpec, client: ProductClient = this.deps.app): Promise<Evaluation> {
    const v = validateTripwire('preview', spec, 0);
    if (!v.ok) throw new AppError('validation', Object.values(v.errors)[0] ?? 'Invalid tripwire');
    return evaluate(spec, await observe(client, spec), today(this.deps.now()));
  }

  async create(pageId: string, fields: { title: string; ownerId: string; decidedOn: string }, by: string): Promise<Decision> {
    const v = validateDecisionFields(fields);
    if (!v.ok) throw new AppError('validation', Object.values(v.errors)[0] ?? 'Invalid decision');
    const existing = await getDecision(this.deps.app, pageId);
    if (existing) throw new AppError('conflict', 'This page already has a decision', 409);
    const now = this.deps.now().toISOString();
    const decision: Decision = {
      v: 1,
      id: `dec_${pageId}`,
      pageId,
      title: fields.title.trim(),
      ownerId: fields.ownerId,
      decidedOn: fields.decidedOn,
      health: 'healthy',
      tripwires: [],
      history: [{ at: now, by, type: 'created', detail: `Decision recorded: ${fields.title.trim()}` }],
    };
    const stored = await putDecision(this.deps.app, pageId, decision, null);
    await this.deps.targets?.set(pageId, []);
    await this.afterSave(null, stored.decision);
    return stored.decision;
  }

  async updateFields(pageId: string, fields: { title: string; ownerId: string; decidedOn: string }, by: string): Promise<Decision> {
    const v = validateDecisionFields(fields);
    if (!v.ok) throw new AppError('validation', Object.values(v.errors)[0] ?? 'Invalid decision');
    return this.mutate(pageId, (d) => ({
      ...d,
      title: fields.title.trim(),
      ownerId: fields.ownerId,
      decidedOn: fields.decidedOn,
      history: addHistory(d.history, { at: this.deps.now().toISOString(), by, type: 'revised', detail: 'Details edited' }),
    }));
  }

  /** `observer` reads the baseline; pass asUser() so editors can't capture data they can't see. */
  async addTripwire(pageId: string, statement: string, spec: TripwireSpec, by: string, observer?: ProductClient): Promise<Decision> {
    const current = await this.require(pageId);
    const v = validateTripwire(statement, spec, current.tripwires.length);
    if (!v.ok) throw new AppError('validation', Object.values(v.errors)[0] ?? 'Invalid tripwire');
    const result = await this.preview(spec, observer ?? this.deps.app);
    const now = this.deps.now().toISOString();
    const observed = { value: result.value, at: now, label: result.label };
    // Watching a page from today: an edit made earlier today is not a change to report.
    if (spec.kind === 'page_changed' && spec.params.since === today(this.deps.now()) && result.state === 'tripped') {
      result.state = 'ok';
      delete result.message;
    }
    const tripwire: Tripwire = {
      ...spec,
      id: this.deps.newId(),
      statement: statement.trim(),
      // A new tripwire that's already broken starts tripped: the owner should know immediately.
      state: result.state,
      baseline: observed,
      last: observed,
      ...(result.state === 'tripped' ? { trippedAt: now } : {}),
      ...(result.message ? { message: result.message } : {}),
    } as Tripwire;
    const target = targetOf(spec);
    if (target && this.deps.targets) {
      const known = (await this.deps.targets.get(pageId)) ?? current.tripwires.map(targetOf).filter((x): x is string => !!x);
      if (!known.includes(target)) await this.deps.targets.set(pageId, [...known, target].slice(-200));
    }
    return this.mutate(pageId, (d) => {
      if (d.health === 'superseded') throw new AppError('validation', 'This decision has been superseded');
      const next: Decision = {
        ...d,
        tripwires: [...d.tripwires, tripwire],
        history: addHistory(d.history, { at: now, by, type: 'tripwire_added', tripwireId: tripwire.id, detail: tripwire.statement }),
      };
      next.health = deriveHealth(next);
      return next;
    });
  }

  async removeTripwire(pageId: string, tripwireId: string, by: string): Promise<Decision> {
    return this.mutate(pageId, (d) => {
      const t = d.tripwires.find((x) => x.id === tripwireId);
      if (!t) throw new AppError('not_found', 'That assumption no longer exists');
      const next: Decision = {
        ...d,
        tripwires: d.tripwires.filter((x) => x.id !== tripwireId),
        history: addHistory(d.history, { at: this.deps.now().toISOString(), by, type: 'tripwire_removed', tripwireId, detail: t.statement }),
      };
      next.health = deriveHealth(next);
      return next;
    });
  }

  async respond(pageId: string, r: ResponseInput): Promise<Decision> {
    if (!r.note?.trim()) throw new AppError('validation', 'Add a short note explaining your response');
    const saved = await this.mutate(pageId, (d) => {
      // The same response sent twice (double click, client retry) is saved once.
      const type = r.action === 'reaffirm' ? 'reaffirmed' : r.action === 'revise' ? 'revised' : 'superseded';
      const now = this.deps.now().getTime();
      if (d.history.slice(0, 5).some((h) => h.type === type && h.by === r.by && h.detail === r.note && now - Date.parse(h.at) < 120_000)) return d;
      let next: Decision;
      try {
        next = respond(d, { ...r, now: this.deps.now().toISOString() } as Response);
      } catch (e) {
        throw new AppError('validation', (e as Error).message);
      }
      // New limits must be valid, or the assumption would be dropped on the next read.
      for (const t of next.tripwires) {
        const v = validateTripwire(t.statement, t, 0);
        if (!v.ok) throw new AppError('validation', Object.values(v.errors)[0] ?? 'Check the new limit');
      }
      return next;
    });
    return this.closeRevisit(saved, r.action, r.note.trim());
  }

  /**
   * After a person responds, wrap up the open Revisit item: comment with their note, then
   * move it to Done if the workflow allows. Only clears the link when the decision is no
   * longer at risk (a Revise may leave other tripwires broken).
   */
  async closeRevisit(d: Decision, action: string, note: string): Promise<Decision> {
    const key = d.revisitIssueKey;
    if (!key || key.startsWith('pending:') || d.health === 'at_risk') return d;
    if (!(await this.isOwnRevisit(d))) {
      // Not an item Tripwire created (the stored value was edited): never touch it.
      return this.mutate(d.pageId, (x) => {
        const next = { ...x };
        delete next.revisitIssueKey;
        return next;
      });
    }
    const verb = action === 'reaffirm' ? 'Reaffirmed' : action === 'revise' ? 'Revised' : 'Superseded';
    let detail: string;
    try {
      const commented = await addComment(this.deps.app, key, `${verb} in Tripwire: ${note}`);
      const closed = await transitionToDone(this.deps.app, key);
      detail = closed ? `Closed ${key}` : commented ? `Commented on ${key} (couldn't move it to Done)` : `Couldn't update ${key}`;
    } catch {
      detail = `Couldn't update ${key}`;
    }
    return this.mutate(d.pageId, (x) => {
      if (x.revisitIssueKey !== key) return x;
      const next: Decision = { ...x, history: addHistory(x.history, { at: this.deps.now().toISOString(), by: 'system', type: 'revisit_closed', detail }) };
      delete next.revisitIssueKey;
      return next;
    });
  }

  /**
   * True if the decision's Revisit key is an item Tripwire created. Keys created before this
   * record existed are adopted once if the issue is titled exactly "Revisit: <decision title>".
   */
  async isOwnRevisit(d: Decision): Promise<boolean> {
    const key = d.revisitIssueKey;
    if (!key || key.startsWith('pending:')) return false;
    if (!this.deps.revisits) return true;
    const known = await this.deps.revisits.get(d.pageId);
    if (known) return known === key;
    const facts = await getIssueFacts(this.deps.app, key).catch(() => null);
    if (facts?.summary !== `Revisit: ${d.title}`.slice(0, 250)) return false;
    await this.deps.revisits.set(d.pageId, key);
    return true;
  }

  /**
   * Read-modify-write with optimistic concurrency. Retries on version conflict (someone else
   * saved in between) up to 3 times, re-applying the change to the fresh copy.
   */
  async mutate(pageId: string, change: (d: Decision) => Decision): Promise<Decision> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const stored = await this.requireStored(pageId);
      const next = change(stored.decision);
      if (JSON.stringify(next) === JSON.stringify(stored.decision)) return stored.decision;
      try {
        const saved = await putDecision(this.deps.app, pageId, next, stored);
        // The decision is saved; labels and issue links are best-effort so a failure here
        // never makes the caller retry (and e.g. add the same assumption twice).
        try {
          await this.afterSave(stored.decision, saved.decision);
        } catch (e) {
          console.warn('tripwire: labels/links not updated', e instanceof AppError ? e.code : (e as Error)?.name);
        }
        return saved.decision;
      } catch (e) {
        if (!isConflict(e) || attempt === 2) throw e;
      }
    }
    throw new AppError('conflict', 'The decision kept changing; try again', 409, true);
  }

  /** Keep labels and Jira issue links in step with the stored decision. */
  async afterSave(before: Decision | null, after: Decision): Promise<void> {
    if (!before || before.health !== after.health) {
      const labels = await getLabels(this.deps.app, after.pageId);
      await syncLabels(this.deps.app, after.pageId, after.health, labels);
    }
    const oldKeys = before ? issueKeysOf(before) : new Map<string, string[]>();
    const newKeys = issueKeysOf(after);
    const titleOrHealthChanged = !before || before.title !== after.title || before.health !== after.health;
    const keys = new Set([...oldKeys.keys(), ...newKeys.keys()]);
    for (const key of keys) {
      const ids = newKeys.get(key) ?? [];
      const same = JSON.stringify(ids) === JSON.stringify(oldKeys.get(key) ?? []);
      if (same && !titleOrHealthChanged) continue;
      try {
        await upsertIssueLink(this.deps.app, key, {
          id: after.id,
          pageId: after.pageId,
          tripwireIds: ids,
        });
      } catch (e) {
        // A deleted or inaccessible issue must not block saving the decision; the tripwire
        // itself already shows "Can't check" for it.
        if (e instanceof AppError && (e.code === 'not_found' || e.code === 'no_access')) {
          console.warn(`tripwire: skipped link on ${key} (${e.code})`);
          continue;
        }
        throw e;
      }
    }
  }

  private async requireStored(pageId: string): Promise<StoredDecision> {
    const s = await getDecision(this.deps.app, pageId);
    if (!s) throw new AppError('not_found', 'No decision on this page yet');
    return s;
  }

  private async require(pageId: string): Promise<Decision> {
    return (await this.requireStored(pageId)).decision;
  }
}
