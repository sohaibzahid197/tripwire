import { route } from '@forge/api';
import { JSON_HEADERS, withRetry, type ProductClient } from '../adapters/http';
import { canViewPage, getDecision, pageUrl } from '../adapters/confluence';
import { getIssueFacts, getIssueLinks } from '../adapters/jira';
import { listRegister } from '../services/register';
import type { Decision, Health, Tripwire } from '../domain/types';
import { ISSUE_KEY } from '../domain/validate';

/**
 * Rovo actions. They return facts and links only, never guesses. Everything a person
 * could not see themselves is filtered out by asking Confluence and Jira as that person.
 */
export type Clients = { user: ProductClient; app: ProductClient };

const HEALTH_WORDS: Record<Health, string> = { healthy: 'Healthy', at_risk: 'At risk', needs_review: 'Needs review', superseded: 'Superseded' };
const STATE_WORDS = { ok: 'holds', tripped: 'no longer holds', unknown: "can't be checked" } as const;

async function jiraBase(app: ProductClient): Promise<string> {
  const res = await withRetry(() => app.requestJira(route`/rest/api/3/serverInfo`, { headers: JSON_HEADERS }));
  if (!res.ok) return '';
  return ((await res.json()) as { baseUrl?: string }).baseUrl ?? '';
}

const names = new Map<string, string>();
async function displayName(app: ProductClient, accountId: string): Promise<string> {
  if (names.has(accountId)) return names.get(accountId)!;
  const res = await withRetry(() => app.requestJira(route`/rest/api/3/user?accountId=${accountId}`, { headers: JSON_HEADERS }));
  const name = res.ok ? ((await res.json()) as { displayName?: string }).displayName ?? 'Unknown user' : 'Unknown user';
  names.set(accountId, name);
  return name;
}

/** "6 Dec 2026, 04:14 UTC" — readable and unambiguous for the model to quote. */
export function when(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}, ${d.toISOString().slice(11, 16)} UTC`;
}

function assumption(t: Tripwire, base: string) {
  const issueKey = t.kind === 'issue_date' || t.kind === 'issue_status' ? t.params.issueKey : undefined;
  return {
    statement: t.statement,
    state: STATE_WORDS[t.state],
    observed: t.last?.label ?? null,
    evidence: t.state === 'ok' ? null : t.message ?? null,
    noLongerHoldsSince: t.state === 'tripped' ? when(t.trippedAt) : null,
    valueWhenAdded: t.baseline?.label ?? null,
    issue: issueKey ? { key: issueKey, url: base ? `${base}/browse/${issueKey}` : null } : null,
  };
}

async function describe(c: Clients, d: Decision, base: string, detail: boolean) {
  const tripwires = detail ? d.tripwires : d.tripwires.filter((t) => t.state !== 'ok');
  const revisit = d.revisitIssueKey && !d.revisitIssueKey.startsWith('pending:') ? d.revisitIssueKey : null;
  const [url, owner] = await Promise.all([pageUrl(c.app, d.pageId), displayName(c.app, d.ownerId)]);
  return {
    title: d.title,
    url,
    health: HEALTH_WORDS[d.health],
    owner,
    decidedOn: d.decidedOn,
    lastCheckedAt: when(d.lastCheckedAt),
    assumptionCount: d.tripwires.length,
    assumptions: tripwires.map((t) => assumption(t, base)),
    revisitItem: revisit ? { key: revisit, url: base ? `${base}/browse/${revisit}` : null } : null,
    ...(d.supersededBy ? { supersededBy: d.supersededBy } : {}),
    ...(detail ? { recentActivity: d.history.slice(0, 5).map((h) => ({ at: when(h.at), what: h.detail })) } : {}),
  };
}

/** list-decisions: decisions by health; default is the ones that need attention. */
export async function listDecisions(c: Clients, input: { health?: string }) {
  const want = String(input.health ?? 'attention').toLowerCase().replace(/[\s-]+/g, '_');
  const SYN: Record<string, string> = { at_risk: 'at_risk', risk: 'at_risk', risky: 'at_risk', broken: 'at_risk', red: 'at_risk', needs_attention: 'attention', review: 'needs_review' };
  const VALID = ['attention', 'at_risk', 'needs_review', 'healthy', 'superseded', 'all'];
  const wanted = SYN[want] ?? want;
  if (!VALID.includes(wanted)) {
    const note = `Unknown health "${input.health}". Use one of: ${VALID.join(', ')}.`;
    return { filter: want, totalVisibleDecisions: 0, countsByHealth: {}, decisions: [], truncated: false, note } as Awaited<ReturnType<typeof listByHealth>>;
  }
  return listByHealth(c, wanted);
}

async function listByHealth(c: Clients, want: string) {
  const { rows } = await listRegister(c.user, c.app);
  const match = (h: Health) => (want === 'all' ? h !== 'superseded' : want === 'attention' ? h === 'at_risk' || h === 'needs_review' : h === want);
  const matching = rows.filter((r) => match(r.health));
  const picked = matching.slice(0, 20);
  const base = await jiraBase(c.app);
  // In parallel: Rovo actions have a time limit.
  const decisions = (
    await Promise.all(
      picked.map(async (r) => {
        const s = await getDecision(c.app, r.pageId);
        return s ? describe(c, s.decision, base, false) : null;
      }),
    )
  ).filter((x) => x !== null);
  const counts = rows.reduce<Record<string, number>>((acc, r) => ((acc[HEALTH_WORDS[r.health]] = (acc[HEALTH_WORDS[r.health]] ?? 0) + 1), acc), {});
  return {
    filter: want,
    totalVisibleDecisions: rows.length,
    countsByHealth: counts,
    decisions,
    truncated: matching.length > picked.length,
    note: decisions.length === 0 ? 'No decisions match. Say so plainly; do not guess.' : 'Only decisions the asking user can view are included.',
  };
}

/** explain-decision: full evidence for one decision, by page id, title, or the current page. */
export async function explainDecision(c: Clients, input: { pageId?: string; title?: string; contextPageId?: string }) {
  if (input.pageId && !/^\d+$/.test(String(input.pageId).trim()) && !input.title) return { found: false, message: 'That is not a valid page id. Ask for the decision title instead.' };
  let pageId = input.pageId && /^\d+$/.test(String(input.pageId).trim()) ? String(input.pageId).trim() : undefined;
  if (!pageId && input.title) {
    const q = String(input.title).toLowerCase();
    const { rows } = await listRegister(c.user, c.app);
    // Words in any order: "Atlas launch" finds "Launch Atlas in Q2".
    const words = q.split(/\W+/).filter((w) => w.length > 2);
    const hits = rows.filter((r) => {
      const t = r.title.toLowerCase();
      return t.includes(q) || (words.length > 0 && words.every((w) => t.includes(w)));
    });
    if (hits.length > 1 && !hits.some((h) => h.title.toLowerCase() === q))
      return { found: false, message: 'More than one decision matches. Ask which one.', matches: hits.slice(0, 10).map((h) => h.title) };
    pageId = (hits.find((h) => h.title.toLowerCase() === q) ?? hits[0])?.pageId;
  }
  if (!input.title) pageId ??= input.contextPageId;
  if (!pageId) return { found: false, message: 'No decision found with that name that you can view.' };
  if (!(await canViewPage(c.user, pageId))) return { found: false, message: 'No decision found that you can view.' };
  const s = await getDecision(c.app, pageId);
  if (!s || !Array.isArray(s.decision.tripwires)) return { found: false, message: 'That page has no Tripwire decision.' };
  return { found: true, decision: await describe(c, s.decision, await jiraBase(c.app), true) };
}

/** decisions-for-issue: which decisions depend on a Jira issue. */
export async function decisionsForIssue(c: Clients, input: { issueKey?: string }) {
  const key = String(input.issueKey ?? '').trim().toUpperCase();
  if (!ISSUE_KEY.test(key)) return { found: false, message: 'Give a Jira issue key like ABC-123.' };
  if (!(await getIssueFacts(c.user, key))) return { found: false, message: `${key} doesn't exist or you can't see it.` };
  const links = await getIssueLinks(c.user, key);
  const base = await jiraBase(c.app);
  const all = links.decisions.filter((x) => x.pageId);
  const picked = all.slice(0, 20);
  let restricted = 0;
  // In parallel: Rovo actions have a time limit.
  const decisions = (
    await Promise.all(
      picked.map(async (l) => {
        if (!(await canViewPage(c.user, l.pageId))) {
          restricted++;
          return null;
        }
        const s = await getDecision(c.app, l.pageId);
        if (!s) return null;
        const d = await describe(c, s.decision, base, true);
        const direct = d.assumptions.filter((a) => a.issue?.key === key);
        const isRevisit = s.decision.revisitIssueKey === key;
        return {
          ...d,
          dependsVia: direct.length ? 'assumption on this issue' : isRevisit ? 'this issue is its Revisit item' : 'a JQL or other assumption',
          assumptions: direct.length ? direct : d.assumptions,
        };
      }),
    )
  ).filter((x) => x !== null);
  return { found: true, issueKey: key, decisions, truncated: all.length > picked.length, restrictedDecisions: restricted, note: restricted ? 'Mention restricted decisions only as a count.' : undefined };
}

/** suggest-tripwires: Jira issues mentioned on a page, with the facts a tripwire would watch. */
export async function suggestTripwires(c: Clients, input: { pageId?: string; contextPageId?: string }) {
  const pageId = String(input.pageId ?? input.contextPageId ?? '');
  if (!/^\d+$/.test(pageId)) return { found: false, message: 'Open a Confluence page or give its page id.' };
  const res = await withRetry(() => c.user.requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`, { headers: JSON_HEADERS }));
  if (!res.ok) return { found: false, message: "That page doesn't exist or you can't view it." };
  const body = ((await res.json()) as { body?: { storage?: { value?: string } } }).body?.storage?.value ?? '';
  const keys = [...new Set(body.match(/\b[A-Z][A-Z0-9_]{1,9}-\d+\b/g) ?? [])].slice(0, 10);
  const existing = (await getDecision(c.app, pageId))?.decision;
  const watched = new Set((existing?.tripwires ?? []).flatMap((t) => (t.kind === 'issue_date' || t.kind === 'issue_status' ? [t.params.issueKey] : [])));
  const facts = await Promise.all(keys.map(async (key) => [key, await getIssueFacts(c.user, key)] as const));
  const candidates = [];
  for (const [key, f] of facts) {
    if (!f) continue;
    candidates.push({
      issueKey: key,
      summary: f.summary,
      dueDate: f.dueDate,
      status: f.status,
      alreadyWatched: watched.has(key),
      suggestion: f.dueDate ? `"${f.summary}" is done by ${f.dueDate} (due date tripwire)` : `"${f.summary}" isn't cancelled (status tripwire)`,
    });
  }
  return {
    found: true,
    hasDecision: !!existing,
    candidates,
    howToAdd: 'Suggestions only. The page owner adds them with "Add assumption" on the Tripwire card; Rovo does not change anything.',
    note: candidates.length ? undefined : 'No Jira issues the user can see are mentioned on this page.',
  };
}
