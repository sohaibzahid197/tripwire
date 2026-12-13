import type { Decision, Health, HistoryEntry, Tripwire } from './types';
import { LIMITS } from './types';
import type { Evaluation } from './evaluate';

/**
 * Health is derived from tripwire states, except Superseded which is terminal.
 * At risk (a hard assumption broke) wins over Needs review (a review date passed, or a
 * watched page was edited — a signal to look again, not proof the decision is wrong).
 */
const SOFT = new Set<Tripwire['kind']>(['review_date', 'page_changed']);

export function deriveHealth(d: Pick<Decision, 'health' | 'tripwires'>): Health {
  if (d.health === 'superseded') return 'superseded';
  const tripped = d.tripwires.filter((t) => t.state === 'tripped');
  if (tripped.some((t) => !SOFT.has(t.kind))) return 'at_risk';
  if (tripped.length > 0) return 'needs_review';
  return 'healthy';
}

export function addHistory(history: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...history].slice(0, LIMITS.maxHistory);
}

export type ApplyResult = { decision: Decision; changed: boolean; newlyTripped: Tripwire[] };

/**
 * Apply fresh evaluations to a decision.
 * Rules:
 *  - ok -> tripped: record tripped + trippedAt.
 *  - tripped stays tripped even if data recovers (hysteresis); a person must Reaffirm/Revise.
 *    Recovery is logged once as data_recovered.
 *  - unknown never trips and never clears a trip; it's logged once when it starts.
 *  - `last` is always refreshed; `changed` is true only when something a person would care about changed.
 */
export function applyEvaluations(
  decision: Decision,
  results: Map<string, Evaluation>,
  now: string,
): ApplyResult {
  if (decision.health === 'superseded') return { decision, changed: false, newlyTripped: [] };
  let history = decision.history;
  let changed = false;
  const newlyTripped: Tripwire[] = [];

  const tripwires = decision.tripwires.map((t): Tripwire => {
    const r = results.get(t.id);
    if (!r) return t;
    const last = { value: r.value, at: now, label: r.label };
    const next: Tripwire = { ...t, last };

    if (r.state === 'unknown') {
      // A trip is never cleared by missing data; keep the tripped state and its message.
      if (t.state === 'tripped') return next;
      if (t.state === 'ok') {
        history = addHistory(history, { at: now, by: 'system', type: 'unknown', tripwireId: t.id, detail: r.message ?? "Can't check" });
        changed = true;
      }
      next.state = 'unknown';
      next.message = r.message;
      return next;
    }

    if (r.state === 'tripped') {
      // Same value a person already reaffirmed, or a watched page with no new version: still ok.
      const seen = (t.state === 'ok' || t.state === 'unknown') && t.baseline && t.baseline.value === r.value && (t.acked || t.kind === 'page_changed');
      if (seen) {
        // Readable again with the value a person already saw: back to ok, not stuck at "Can't check".
        if (t.state === 'unknown') changed = true;
        next.state = 'ok';
        delete next.message;
        return next;
      }
      if (t.state !== 'tripped') {
        delete next.acked;
        next.state = 'tripped';
        next.trippedAt = now;
        next.message = r.message;
        const type = SOFT.has(t.kind) ? 'review_due' : 'tripped';
        const was = t.baseline?.label && t.baseline.value !== r.value ? ` (was: ${t.baseline.label})` : '';
        history = addHistory(history, { at: now, by: 'system', type, tripwireId: t.id, detail: `${r.message ?? r.label}${was}` });
        newlyTripped.push(next);
        changed = true;
      }
      return next;
    }

    // r.state === 'ok'
    if (t.state === 'tripped') {
      // Hysteresis: stay tripped. Log recovery once (message marks it).
      const recoveredNote = `Data is back within the limit (${r.label}); still needs a person to reaffirm`;
      if (t.message !== recoveredNote) {
        history = addHistory(history, { at: now, by: 'system', type: 'data_recovered', tripwireId: t.id, detail: recoveredNote });
        next.message = recoveredNote;
        changed = true;
      }
      return next;
    }
    if (t.state === 'unknown') changed = true; // came back from unknown
    // The data recovered: a later return to the old value is a new breach, so forget the acknowledgement.
    if (t.acked && t.baseline && t.baseline.value !== r.value) {
      delete next.acked;
      changed = true;
    }
    next.state = 'ok';
    delete next.message;
    return next;
  });

  const updated: Decision = { ...decision, tripwires, history, lastCheckedAt: now };
  const health = deriveHealth(updated);
  if (health !== decision.health) changed = true;
  updated.health = health;
  return { decision: updated, changed, newlyTripped };
}

export type Response =
  | { action: 'reaffirm'; by: string; note: string; newLimits?: Record<string, string | number>; now: string }
  | { action: 'revise'; by: string; note: string; newLimits?: Record<string, string | number>; now: string }
  | { action: 'supersede'; by: string; note: string; supersededBy: string; now: string };

/** Response without the timestamp (the service stamps it). Distributes over the union. */
export type ResponseInput = Response extends infer R ? (R extends unknown ? Omit<R, 'now'> : never) : never;

/**
 * A person responds to an at-risk / needs-review decision.
 * Reaffirm: tripped tripwires go back to ok, optionally with new limits; baseline reset.
 * Revise: same reset, recorded as a revision (caller has edited the tripwires).
 * Supersede: terminal.
 */
export function respond(decision: Decision, r: Response): Decision {
  if (decision.health === 'superseded') throw new Error('Decision is already superseded');
  if (!r.note.trim()) throw new Error('A note is required');

  if (r.action === 'supersede') {
    return {
      ...decision,
      health: 'superseded',
      supersededBy: r.supersededBy,
      history: addHistory(decision.history, { at: r.now, by: r.by, type: 'superseded', detail: r.note }),
    };
  }

  const tripwires = decision.tripwires.map((t): Tripwire => {
    if (t.state !== 'tripped') return t;
    // The person has seen this value: don't trip again on the same value (only on a new change).
    const reset: Tripwire = { ...t, state: 'ok', baseline: t.last, acked: true };
    delete reset.trippedAt;
    delete reset.message;
    const newLimit = r.newLimits?.[t.id];
    if (newLimit !== undefined && newLimit !== '') {
      // A new limit is judged on its own: if the current value still breaks it, it trips again.
      delete reset.acked;
      return withNewLimit(reset, newLimit);
    }
    return reset;
  });
  const type = r.action === 'reaffirm' ? 'reaffirmed' : 'revised';
  const updated: Decision = {
    ...decision,
    tripwires,
    history: addHistory(decision.history, { at: r.now, by: r.by, type, detail: r.note }),
  };
  updated.health = deriveHealth(updated);
  return updated;
}

function withNewLimit(t: Tripwire, limit: string | number): Tripwire {
  switch (t.kind) {
    case 'issue_date':
      return { ...t, params: { ...t.params, limit: String(limit) } };
    case 'review_date':
      return { ...t, params: { ...t.params, date: String(limit) } };
    case 'jql_count':
      return { ...t, params: { ...t.params, threshold: Number(limit) } };
    case 'page_changed':
      return { ...t, params: { ...t.params, since: String(limit) } };
    case 'issue_status':
      return t; // no single limit to change
  }
}
