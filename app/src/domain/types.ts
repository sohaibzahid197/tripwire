// Core domain types for Tripwire. Pure data: no Forge or network imports here.

export type Health = 'healthy' | 'at_risk' | 'needs_review' | 'superseded';
export type TripwireState = 'ok' | 'tripped' | 'unknown';

export type IssueDateParams = { issueKey: string; field: 'duedate'; limit: string /* YYYY-MM-DD */ };
export type IssueStatusParams = { issueKey: string; badStatuses: string[] };
export type Comparator = 'gt' | 'gte' | 'lt' | 'lte';
export type JqlCountParams = { jql: string; operator: Comparator; threshold: number };
export type ReviewDateParams = { date: string /* YYYY-MM-DD */ };
export type PageChangedParams = { pageId: string; since: string /* YYYY-MM-DD */ };

export type TripwireSpec =
  | { kind: 'issue_date'; params: IssueDateParams }
  | { kind: 'issue_status'; params: IssueStatusParams }
  | { kind: 'jql_count'; params: JqlCountParams }
  | { kind: 'review_date'; params: ReviewDateParams }
  | { kind: 'page_changed'; params: PageChangedParams };

export type TripwireKind = TripwireSpec['kind'];

/** What we saw when we last looked. `value` is human-readable and stable for comparison. */
export type Observed = { value: string | number | null; at: string /* ISO datetime */; label?: string };

export type Tripwire = TripwireSpec & {
  id: string;
  statement: string;
  state: TripwireState;
  baseline?: Observed;
  last?: Observed;
  trippedAt?: string;
  message?: string; // why unknown, or what tripped it
  acked?: boolean; // a person reaffirmed the baseline value; don't trip on it again
};

export type HistoryType =
  | 'created'
  | 'tripwire_added'
  | 'tripwire_removed'
  | 'tripped'
  | 'data_recovered'
  | 'unknown'
  | 'review_due'
  | 'reaffirmed'
  | 'revised'
  | 'superseded'
  | 'revisit_created'
  | 'revisit_closed';

export type HistoryEntry = {
  at: string;
  by: 'system' | string; // accountId when a person did it
  type: HistoryType;
  tripwireId?: string;
  detail: string;
};

export type Decision = {
  v: 1;
  id: string;
  pageId: string;
  title: string;
  ownerId: string;
  decidedOn: string; // YYYY-MM-DD
  health: Health;
  supersededBy?: string;
  tripwires: Tripwire[];
  revisitIssueKey?: string;
  history: HistoryEntry[];
  lastCheckedAt?: string;
  lastError?: string;
};

/** Raw facts fetched from Jira for one tripwire. Produced by adapters, consumed by evaluators. */
export type Observation =
  | { kind: 'issue'; found: true; dueDate: string | null; status: string; resolution: string | null }
  | { kind: 'issue'; found: false; reason: 'not_found' | 'no_access' | 'error'; message?: string }
  | { kind: 'count'; ok: true; count: number }
  | { kind: 'count'; ok: false; message: string }
  | { kind: 'page'; found: true; version: number; editedAt: string; title: string }
  | { kind: 'page'; found: false; reason: 'not_found' | 'error' }
  | { kind: 'none' }; // review_date needs no fetch

export const LIMITS = {
  maxTripwires: 10,
  maxHistory: 50,
  maxTitle: 200,
  maxStatement: 300,
  maxJql: 2000,
  maxBadStatuses: 10,
} as const;
