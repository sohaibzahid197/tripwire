import type { Comparator, Observation, TripwireSpec, TripwireState } from './types';

export type Evaluation = {
  state: TripwireState;
  value: string | number | null; // the observed value used for the decision
  label: string; // short human text, e.g. "Due 14 Feb 2027 · limit 1 Feb 2027"
  message?: string; // why tripped / unknown
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2027-02-14" -> "14 Feb 2027". Returns the input unchanged if it is not an ISO date. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'none';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : iso;
}

/** Compare two YYYY-MM-DD strings. Lexicographic order equals date order for this format. */
function dateAfter(a: string, b: string): boolean {
  return a.slice(0, 10) > b.slice(0, 10);
}

const OP_TEXT: Record<Comparator, string> = { gt: '>', gte: '≥', lt: '<', lte: '≤' };

export function compare(value: number, op: Comparator, threshold: number): boolean {
  switch (op) {
    case 'gt':
      return value > threshold;
    case 'gte':
      return value >= threshold;
    case 'lt':
      return value < threshold;
    case 'lte':
      return value <= threshold;
  }
}

function unknown(message: string): Evaluation {
  return { state: 'unknown', value: null, label: "Can't check", message };
}

/**
 * Pure evaluation of one tripwire against fresh facts.
 * `today` is YYYY-MM-DD (injected for testability).
 */
export function evaluate(spec: TripwireSpec, obs: Observation, today: string): Evaluation {
  switch (spec.kind) {
    case 'issue_date': {
      if (obs.kind !== 'issue') return unknown('Internal error: expected issue data');
      if (!obs.found) return unknown(issueMissing(spec.params.issueKey, obs.reason));
      const { limit } = spec.params;
      const due = obs.dueDate;
      const label = `Due ${formatDate(due)} · limit ${formatDate(limit)}`;
      if (!due) {
        return { state: 'tripped', value: null, label, message: `${spec.params.issueKey} has no due date any more` };
      }
      if (dateAfter(due, limit)) {
        return { state: 'tripped', value: due, label, message: `Due date ${formatDate(due)} is after the limit ${formatDate(limit)}` };
      }
      return { state: 'ok', value: due, label };
    }
    case 'issue_status': {
      if (obs.kind !== 'issue') return unknown('Internal error: expected issue data');
      if (!obs.found) return unknown(issueMissing(spec.params.issueKey, obs.reason));
      const bad = spec.params.badStatuses.map((s) => s.trim().toLowerCase());
      const status = obs.status;
      const resolution = obs.resolution;
      const label = resolution ? `${status} (${resolution})` : status;
      const hit = [status, resolution].find((v) => v !== null && bad.includes(v.toLowerCase()));
      if (hit) {
        return { state: 'tripped', value: label, label: `Status: ${label}`, message: `${spec.params.issueKey} is now ${hit}` };
      }
      return { state: 'ok', value: label, label: `Status: ${label}` };
    }
    case 'jql_count': {
      if (obs.kind !== 'count') return unknown('Internal error: expected a count');
      if (!obs.ok) return unknown(`Jira search failed: ${obs.message}`);
      const { operator, threshold } = spec.params;
      const label = `${obs.count} matching · trips at ${OP_TEXT[operator]} ${threshold}`;
      if (compare(obs.count, operator, threshold)) {
        return { state: 'tripped', value: obs.count, label, message: `Count is ${obs.count}, which is ${OP_TEXT[operator]} ${threshold}` };
      }
      return { state: 'ok', value: obs.count, label };
    }
    case 'page_changed': {
      if (obs.kind !== 'page') return unknown('Internal error: expected page data');
      if (!obs.found) return unknown(obs.reason === 'not_found' ? `Page ${spec.params.pageId} was not found (deleted or restricted?)` : "Couldn't read the page from Confluence");
      const { since } = spec.params;
      const edited = obs.editedAt.slice(0, 10);
      const label = `"${obs.title}" last edited ${formatDate(edited)} (version ${obs.version}) · watching since ${formatDate(since)}`;
      if (edited >= since) {
        return { state: 'tripped', value: obs.version, label, message: `"${obs.title}" was edited on ${formatDate(edited)} (watching from ${formatDate(since)})` };
      }
      return { state: 'ok', value: obs.version, label };
    }
    case 'review_date': {
      const { date } = spec.params;
      const label = `Review by ${formatDate(date)}`;
      if (today >= date) {
        return { state: 'tripped', value: today, label, message: `Review date ${formatDate(date)} has passed` };
      }
      return { state: 'ok', value: today, label };
    }
  }
}

function issueMissing(key: string, reason: 'not_found' | 'no_access' | 'error'): string {
  if (reason === 'not_found') return `${key} was not found (deleted or moved?)`;
  if (reason === 'no_access') return `Tripwire can't access ${key}`;
  return `Couldn't read ${key} from Jira`;
}
