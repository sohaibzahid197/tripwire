import type { ProductClient } from '../adapters/http';
import { getDecision, searchDecisionPages } from '../adapters/confluence';
import type { Health } from '../domain/types';

export type RegisterRow = {
  pageId: string;
  title: string;
  spaceKey?: string;
  health: Health;
  ownerId: string;
  tripped: number;
  total: number;
  unknown: number;
  lastCheckedAt?: string;
};

export const MAX_ROWS = 200;
const ORDER: Record<Health, number> = { at_risk: 0, needs_review: 1, healthy: 2, superseded: 3 };

/** At risk first, then needs review, healthy, superseded; oldest check first within a group. */
export function sortRows(rows: RegisterRow[]): RegisterRow[] {
  return [...rows].sort((a, b) => ORDER[a.health] - ORDER[b.health] || (a.lastCheckedAt ?? '').localeCompare(b.lastCheckedAt ?? ''));
}

/**
 * List decisions the user can see. Search runs as the user (Confluence drops pages they
 * can't view); the decision itself is read as the app.
 */
export async function listRegister(user: ProductClient, app: ProductClient): Promise<{ rows: RegisterRow[]; truncated: boolean }> {
  const pages: Array<{ id: string; title: string; spaceKey?: string }> = [];
  let start: number | null = 0;
  while (start !== null && pages.length < MAX_ROWS) {
    const r = await searchDecisionPages(user, { includeSuperseded: true, start, limit: 100 });
    pages.push(...r.pages);
    start = r.next;
  }
  const rows: RegisterRow[] = [];
  const slice = pages.slice(0, MAX_ROWS);
  for (let i = 0; i < slice.length; i += 10) {
    const batch = await Promise.all(slice.slice(i, i + 10).map(async (p) => ({ p, s: await getDecision(app, p.id).catch(() => null) })));
    for (const { p, s } of batch) {
      const d = s?.decision;
      // Skip pages without a current-format decision (e.g. old prototypes).
      if (!d || d.v !== 1 || !Array.isArray(d.tripwires)) continue;
      rows.push({
        pageId: p.id,
        title: d.title,
        spaceKey: p.spaceKey,
        health: d.health,
        ownerId: d.ownerId,
        tripped: d.tripwires.filter((t) => t.state === 'tripped').length,
        unknown: d.tripwires.filter((t) => t.state === 'unknown').length,
        total: d.tripwires.length,
        lastCheckedAt: d.lastCheckedAt,
      });
    }
  }
  return { rows: sortRows(rows), truncated: start !== null || pages.length > MAX_ROWS };
}
