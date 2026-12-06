import type { Comparator, TripwireSpec } from './types';
import { LIMITS } from './types';

export type ValidationResult = { ok: true } | { ok: false; errors: Record<string, string> };

export const ISSUE_KEY = /^[A-Z][A-Z0-9_]{0,9}-[1-9][0-9]{0,8}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const COMPARATORS: Comparator[] = ['gt', 'gte', 'lt', 'lte'];

export function isIsoDate(s: unknown): s is string {
  if (typeof s !== 'string' || !ISO_DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function validateDecisionFields(input: { title?: unknown; ownerId?: unknown; decidedOn?: unknown }): ValidationResult {
  const errors: Record<string, string> = {};
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title) errors.title = 'Give the decision a title';
  else if (title.length > LIMITS.maxTitle) errors.title = `Keep the title under ${LIMITS.maxTitle} characters`;
  if (typeof input.ownerId !== 'string' || !/^[A-Za-z0-9:_-]{6,128}$/.test(input.ownerId)) errors.ownerId = 'Choose an owner';
  if (!isIsoDate(input.decidedOn)) errors.decidedOn = 'Choose the date the decision was made';
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true };
}

const PENDING_CLAIM = /^pending:[\w-]{1,40}(:\d{10,15})?$/;

/**
 * Decisions are stored in a page property that page editors could also write directly
 * through the REST API, so never trust it: drop anything Tripwire itself wouldn't have saved.
 * Returns null when the value isn't a Tripwire decision at all.
 */
export function sanitizeDecision(raw: unknown): import('./types').Decision | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as import('./types').Decision;
  if (d.v !== 1 || !Array.isArray(d.tripwires) || typeof d.title !== 'string' || typeof d.ownerId !== 'string') return null;
  const tripwires = d.tripwires.filter((t, i) => t && typeof t.id === 'string' && validateTripwire(t.statement, t, Math.min(i, 0)).ok).slice(0, LIMITS.maxTripwires);
  const key = d.revisitIssueKey;
  const revisitOk = typeof key === 'string' && (ISSUE_KEY.test(key) || PENDING_CLAIM.test(key));
  const out = { ...d, tripwires, history: Array.isArray(d.history) ? d.history : [] };
  if (!revisitOk) delete out.revisitIssueKey;
  return out;
}

export function validateTripwire(statement: unknown, spec: unknown, existingCount: number): ValidationResult {
  const errors: Record<string, string> = {};
  const s = typeof statement === 'string' ? statement.trim() : '';
  if (!s) errors.statement = 'Say what must stay true';
  else if (s.length > LIMITS.maxStatement) errors.statement = `Keep it under ${LIMITS.maxStatement} characters`;
  if (existingCount >= LIMITS.maxTripwires) errors.statement = `A decision can watch up to ${LIMITS.maxTripwires} assumptions`;

  if (!spec || typeof spec !== 'object') {
    errors.kind = 'Choose how to check it';
    return { ok: false, errors };
  }
  const t = spec as TripwireSpec;
  const p = (t as { params?: Record<string, unknown> }).params ?? {};
  switch (t.kind) {
    case 'issue_date':
      if (typeof p.issueKey !== 'string' || !ISSUE_KEY.test(p.issueKey)) errors.issueKey = 'Enter a Jira issue key like ABC-123';
      if (p.field !== 'duedate') errors.field = 'Choose a date field';
      if (!isIsoDate(p.limit)) errors.limit = 'Choose the latest acceptable date';
      break;
    case 'issue_status':
      if (typeof p.issueKey !== 'string' || !ISSUE_KEY.test(p.issueKey)) errors.issueKey = 'Enter a Jira issue key like ABC-123';
      if (!Array.isArray(p.badStatuses) || p.badStatuses.length === 0) errors.badStatuses = 'Choose at least one status that breaks this assumption';
      else if (p.badStatuses.length > LIMITS.maxBadStatuses || !p.badStatuses.every((x) => typeof x === 'string' && x.trim() && x.length <= 60))
        errors.badStatuses = 'Status names must be short text';
      break;
    case 'jql_count':
      if (typeof p.jql !== 'string' || !p.jql.trim()) errors.jql = 'Enter a JQL query';
      else if (p.jql.length > LIMITS.maxJql) errors.jql = `Keep JQL under ${LIMITS.maxJql} characters`;
      if (!COMPARATORS.includes(p.operator as Comparator)) errors.operator = 'Choose a comparison';
      if (typeof p.threshold !== 'number' || !Number.isInteger(p.threshold) || p.threshold < 0 || p.threshold > 1_000_000)
        errors.threshold = 'Enter a whole number';
      break;
    case 'review_date':
      if (!isIsoDate(p.date)) errors.date = 'Choose a review date';
      break;
    case 'page_changed':
      if (typeof p.pageId !== 'string' || !/^\d{1,20}$/.test(p.pageId)) errors.pageId = 'Paste a Confluence page link or page id';
      if (!isIsoDate(p.since)) errors.since = 'Choose the date to watch from';
      break;
    default:
      errors.kind = 'Choose how to check it';
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true };
}
