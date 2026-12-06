import type { Health, TripwireKind, TripwireState } from '../domain/types';

export const HEALTH_TEXT: Record<Health, string> = {
  healthy: 'Healthy',
  at_risk: 'At risk',
  needs_review: 'Needs review',
  superseded: 'Superseded',
};

export const HEALTH_APPEARANCE: Record<Health, 'success' | 'removed' | 'moved' | 'default'> = {
  healthy: 'success',
  at_risk: 'removed',
  needs_review: 'moved',
  superseded: 'default',
};

export const STATE_TEXT: Record<TripwireState, string> = { ok: 'Holds', tripped: 'No longer holds', unknown: "Can't check" };
export const STATE_APPEARANCE: Record<TripwireState, 'success' | 'removed' | 'default'> = { ok: 'success', tripped: 'removed', unknown: 'default' };

export const KIND_TEXT: Record<TripwireKind, string> = {
  issue_date: "A Jira issue's due date",
  issue_status: "A Jira issue's status",
  jql_count: 'A count of Jira issues (JQL)',
  review_date: 'A review date',
  page_changed: 'A Confluence page being edited',
};

export const COPY = {
  emptyTitle: 'Record the decision on this page',
  emptyBody: 'Tripwire watches the assumptions behind a decision and tells the owner when one stops being true.',
  noTripwires: 'Add the first assumption this decision depends on — for example "Payments epic ships by 1 Feb".',
  readOnly: 'Only people who can edit this page can change this decision.',
};

export function formatDateTime(iso?: string): string {
  if (!iso) return 'never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
