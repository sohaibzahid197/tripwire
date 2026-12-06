import { evaluate, formatDate, compare } from '../src/domain/evaluate';
import { applyEvaluations, deriveHealth, respond, addHistory } from '../src/domain/health';
import { validateDecisionFields, validateTripwire, isIsoDate } from '../src/domain/validate';
import type { Decision, Observation, Tripwire, TripwireSpec, HistoryEntry } from '../src/domain/types';
import { LIMITS } from '../src/domain/types';

const TODAY = '2026-12-05';
const NOW = '2026-12-05T10:00:00.000Z';
const LATER = '2026-12-05T11:00:00.000Z';

const issue = (dueDate: string | null, status = 'In Progress', resolution: string | null = null): Observation => ({
  kind: 'issue', found: true, dueDate, status, resolution,
});
const dateSpec: TripwireSpec = { kind: 'issue_date', params: { issueKey: 'MSD-12', field: 'duedate', limit: '2027-02-01' } };
const statusSpec: TripwireSpec = { kind: 'issue_status', params: { issueKey: 'MSD-30', badStatuses: ["Won't Do", 'Cancelled'] } };
const countSpec: TripwireSpec = { kind: 'jql_count', params: { jql: 'priority = P1 AND resolution is EMPTY', operator: 'gte', threshold: 20 } };
const reviewSpec: TripwireSpec = { kind: 'review_date', params: { date: '2026-12-31' } };

function tw(id: string, spec: TripwireSpec, state: Tripwire['state'] = 'ok'): Tripwire {
  return { ...spec, id, statement: `assumption ${id}`, state } as Tripwire;
}
function decision(tripwires: Tripwire[], health: Decision['health'] = 'healthy'): Decision {
  return { v: 1, id: 'dec_1', pageId: '1', title: 'Launch in Q2', ownerId: 'acc-123456', decidedOn: '2026-09-12', health, tripwires, history: [] };
}

describe('formatDate', () => {
  test('formats ISO dates', () => expect(formatDate('2027-02-14')).toBe('14 Feb 2027'));
  test('handles datetimes', () => expect(formatDate('2027-02-14T10:00:00Z')).toBe('14 Feb 2027'));
  test('null is none', () => expect(formatDate(null)).toBe('none'));
  test('non-date returned unchanged', () => expect(formatDate('soon')).toBe('soon'));
  test('invalid month returned unchanged', () => expect(formatDate('2027-13-01')).toBe('2027-13-01'));
});

describe('compare', () => {
  test.each([
    [5, 'gt', 4, true], [4, 'gt', 4, false], [4, 'gte', 4, true], [3, 'gte', 4, false],
    [3, 'lt', 4, true], [4, 'lt', 4, false], [4, 'lte', 4, true], [5, 'lte', 4, false],
  ] as const)('%i %s %i -> %s', (v, op, t, expected) => expect(compare(v, op, t)).toBe(expected));
});

describe('evaluate: issue_date', () => {
  test('before limit is ok', () => expect(evaluate(dateSpec, issue('2027-01-28'), TODAY).state).toBe('ok'));
  test('equal to limit is ok (boundary)', () => expect(evaluate(dateSpec, issue('2027-02-01'), TODAY).state).toBe('ok'));
  test('one day after limit trips', () => {
    const r = evaluate(dateSpec, issue('2027-02-02'), TODAY);
    expect(r.state).toBe('tripped');
    expect(r.message).toContain('2 Feb 2027');
    expect(r.label).toBe('Due 2 Feb 2027 · limit 1 Feb 2027');
  });
  test('cleared due date trips', () => {
    const r = evaluate(dateSpec, issue(null), TODAY);
    expect(r.state).toBe('tripped');
    expect(r.message).toContain('no due date');
  });
  test('missing issue is unknown, not tripped', () => {
    const r = evaluate(dateSpec, { kind: 'issue', found: false, reason: 'not_found' }, TODAY);
    expect(r.state).toBe('unknown');
    expect(r.message).toContain('not found');
  });
  test('no access is unknown', () =>
    expect(evaluate(dateSpec, { kind: 'issue', found: false, reason: 'no_access' }, TODAY).message).toContain("can't access"));
  test('fetch error is unknown', () =>
    expect(evaluate(dateSpec, { kind: 'issue', found: false, reason: 'error' }, TODAY).message).toContain("Couldn't read"));
  test('wrong observation kind is unknown', () => expect(evaluate(dateSpec, { kind: 'none' }, TODAY).state).toBe('unknown'));
});

describe('evaluate: issue_status', () => {
  test('normal status is ok', () => {
    const r = evaluate(statusSpec, issue(null, 'In Progress'), TODAY);
    expect(r).toMatchObject({ state: 'ok', label: 'Status: In Progress' });
  });
  test('bad status trips, case-insensitive', () => {
    const r = evaluate(statusSpec, issue(null, 'cancelled'), TODAY);
    expect(r.state).toBe('tripped');
    expect(r.message).toBe('MSD-30 is now cancelled');
  });
  test('bad resolution trips even with Done status', () => {
    const r = evaluate(statusSpec, issue(null, 'Done', "Won't Do"), TODAY);
    expect(r.state).toBe('tripped');
    expect(r.label).toBe("Status: Done (Won't Do)");
  });
  test('missing issue is unknown', () =>
    expect(evaluate(statusSpec, { kind: 'issue', found: false, reason: 'not_found' }, TODAY).state).toBe('unknown'));
  test('wrong observation kind is unknown', () =>
    expect(evaluate(statusSpec, { kind: 'count', ok: true, count: 1 }, TODAY).state).toBe('unknown'));
});

describe('evaluate: jql_count', () => {
  test('below threshold is ok', () => expect(evaluate(countSpec, { kind: 'count', ok: true, count: 7 }, TODAY).state).toBe('ok'));
  test('at threshold with gte trips', () => {
    const r = evaluate(countSpec, { kind: 'count', ok: true, count: 20 }, TODAY);
    expect(r.state).toBe('tripped');
    expect(r.label).toBe('20 matching · trips at ≥ 20');
  });
  test('zero count with lt 1 trips (e.g. "at least one QA engineer assigned")', () => {
    const spec: TripwireSpec = { kind: 'jql_count', params: { jql: 'x', operator: 'lt', threshold: 1 } };
    expect(evaluate(spec, { kind: 'count', ok: true, count: 0 }, TODAY).state).toBe('tripped');
  });
  test('search failure is unknown', () => {
    const r = evaluate(countSpec, { kind: 'count', ok: false, message: 'bad JQL' }, TODAY);
    expect(r).toMatchObject({ state: 'unknown', message: 'Jira search failed: bad JQL' });
  });
  test('wrong observation kind is unknown', () => expect(evaluate(countSpec, issue('2027-01-01'), TODAY).state).toBe('unknown'));
});

describe('evaluate: review_date', () => {
  test('before date is ok', () => expect(evaluate(reviewSpec, { kind: 'none' }, TODAY).state).toBe('ok'));
  test('on the date trips', () => expect(evaluate(reviewSpec, { kind: 'none' }, '2026-12-31').state).toBe('tripped'));
  test('after the date trips', () => expect(evaluate(reviewSpec, { kind: 'none' }, '2027-01-02').message).toContain('31 Dec 2026'));
});

describe('deriveHealth', () => {
  test('all ok is healthy', () => expect(deriveHealth(decision([tw('a', dateSpec)]))).toBe('healthy'));
  test('no tripwires is healthy', () => expect(deriveHealth(decision([]))).toBe('healthy'));
  test('unknown does not change health', () => expect(deriveHealth(decision([tw('a', dateSpec, 'unknown')]))).toBe('healthy'));
  test('tripped data tripwire is at risk', () => expect(deriveHealth(decision([tw('a', dateSpec, 'tripped')]))).toBe('at_risk'));
  test('tripped review date is needs review', () => expect(deriveHealth(decision([tw('r', reviewSpec, 'tripped')]))).toBe('needs_review'));
  test('at risk wins over needs review', () =>
    expect(deriveHealth(decision([tw('r', reviewSpec, 'tripped'), tw('a', dateSpec, 'tripped')]))).toBe('at_risk'));
  test('superseded is terminal', () => expect(deriveHealth(decision([tw('a', dateSpec, 'tripped')], 'superseded'))).toBe('superseded'));
});

describe('applyEvaluations', () => {
  const ok = { state: 'ok' as const, value: '2027-01-28', label: 'Due 28 Jan 2027 · limit 1 Feb 2027' };
  const trip = { state: 'tripped' as const, value: '2027-02-14', label: 'Due 14 Feb 2027 · limit 1 Feb 2027', message: 'Due date 14 Feb 2027 is after the limit 1 Feb 2027' };
  const unk = { state: 'unknown' as const, value: null, label: "Can't check", message: 'MSD-12 was not found' };

  test('ok stays ok: refreshes last, not a meaningful change', () => {
    const r = applyEvaluations(decision([tw('a', dateSpec)]), new Map([['a', ok]]), NOW);
    expect(r.changed).toBe(false);
    expect(r.decision.tripwires[0]?.last).toEqual({ value: '2027-01-28', at: NOW, label: ok.label });
    expect(r.decision.lastCheckedAt).toBe(NOW);
  });
  test('ok -> tripped: at risk, history, newlyTripped', () => {
    const r = applyEvaluations(decision([tw('a', dateSpec)]), new Map([['a', trip]]), NOW);
    expect(r.changed).toBe(true);
    expect(r.decision.health).toBe('at_risk');
    expect(r.decision.tripwires[0]).toMatchObject({ state: 'tripped', trippedAt: NOW, message: trip.message });
    expect(r.decision.history[0]).toMatchObject({ type: 'tripped', tripwireId: 'a', by: 'system' });
    expect(r.newlyTripped).toHaveLength(1);
  });
  test('tripped again is idempotent (no duplicate history)', () => {
    const first = applyEvaluations(decision([tw('a', dateSpec)]), new Map([['a', trip]]), NOW).decision;
    const second = applyEvaluations(first, new Map([['a', trip]]), LATER);
    expect(second.changed).toBe(false);
    expect(second.newlyTripped).toHaveLength(0);
    expect(second.decision.history).toHaveLength(1);
  });
  test('hysteresis: data recovering keeps trip, logs recovery once', () => {
    const tripped = applyEvaluations(decision([tw('a', dateSpec)]), new Map([['a', trip]]), NOW).decision;
    const r1 = applyEvaluations(tripped, new Map([['a', ok]]), LATER);
    expect(r1.decision.tripwires[0]?.state).toBe('tripped');
    expect(r1.decision.health).toBe('at_risk');
    expect(r1.decision.history[0]?.type).toBe('data_recovered');
    expect(r1.changed).toBe(true);
    const r2 = applyEvaluations(r1.decision, new Map([['a', ok]]), LATER);
    expect(r2.changed).toBe(false);
    expect(r2.decision.history.filter((h) => h.type === 'data_recovered')).toHaveLength(1);
  });
  test('unknown from ok: logged once, health unchanged', () => {
    const r1 = applyEvaluations(decision([tw('a', dateSpec)]), new Map([['a', unk]]), NOW);
    expect(r1.decision.tripwires[0]).toMatchObject({ state: 'unknown', message: unk.message });
    expect(r1.decision.health).toBe('healthy');
    expect(r1.changed).toBe(true);
    const r2 = applyEvaluations(r1.decision, new Map([['a', unk]]), LATER);
    expect(r2.changed).toBe(false);
    expect(r2.decision.history).toHaveLength(1);
  });
  test('unknown never clears a trip', () => {
    const tripped = applyEvaluations(decision([tw('a', dateSpec)]), new Map([['a', trip]]), NOW).decision;
    const r = applyEvaluations(tripped, new Map([['a', unk]]), LATER);
    expect(r.decision.tripwires[0]).toMatchObject({ state: 'tripped', message: trip.message });
    expect(r.decision.health).toBe('at_risk');
  });
  test('unknown -> ok counts as a change and clears message', () => {
    const r1 = applyEvaluations(decision([tw('a', dateSpec)]), new Map([['a', unk]]), NOW);
    const r2 = applyEvaluations(r1.decision, new Map([['a', ok]]), LATER);
    expect(r2.changed).toBe(true);
    expect(r2.decision.tripwires[0]?.state).toBe('ok');
    expect(r2.decision.tripwires[0]?.message).toBeUndefined();
  });
  test('review date trip logs review_due and gives needs review', () => {
    const r = applyEvaluations(decision([tw('r', reviewSpec)]), new Map([['r', { state: 'tripped', value: '2027-01-01', label: 'Review by 31 Dec 2026', message: 'passed' }]]), NOW);
    expect(r.decision.health).toBe('needs_review');
    expect(r.decision.history[0]?.type).toBe('review_due');
  });
  test('tripwires without results are untouched', () => {
    const d = decision([tw('a', dateSpec), tw('b', statusSpec)]);
    const r = applyEvaluations(d, new Map([['a', ok]]), NOW);
    expect(r.decision.tripwires[1]).toBe(d.tripwires[1]);
  });
  test('superseded decisions are never evaluated', () => {
    const d = decision([tw('a', dateSpec)], 'superseded');
    const r = applyEvaluations(d, new Map([['a', trip]]), NOW);
    expect(r.decision).toBe(d);
    expect(r.changed).toBe(false);
  });
});

describe('respond', () => {
  const tripped = (): Decision => {
    const d = decision([tw('a', dateSpec, 'tripped'), tw('c', countSpec, 'tripped'), tw('r', reviewSpec, 'tripped'), tw('s', statusSpec, 'tripped'), tw('ok', dateSpec)], 'at_risk');
    d.tripwires[0] = { ...d.tripwires[0]!, trippedAt: NOW, message: 'x', last: { value: '2027-02-14', at: NOW } };
    return d;
  };
  test('reaffirm resets trips, sets baseline, healthy, logged', () => {
    const r = respond(tripped(), { action: 'reaffirm', by: 'acc-priya', note: 'Still worth it', now: LATER });
    expect(r.health).toBe('healthy');
    expect(r.tripwires.every((t) => t.state === 'ok')).toBe(true);
    expect(r.tripwires[0]).toMatchObject({ baseline: { value: '2027-02-14', at: NOW } });
    expect(r.tripwires[0]?.trippedAt).toBeUndefined();
    expect(r.history[0]).toMatchObject({ type: 'reaffirmed', by: 'acc-priya', detail: 'Still worth it' });
  });
  test('reaffirm with new limits updates each kind', () => {
    const r = respond(tripped(), { action: 'reaffirm', by: 'p', note: 'moved', now: LATER, newLimits: { a: '2027-03-01', c: 30, r: '2027-03-31', s: 'ignored' } });
    const byId = Object.fromEntries(r.tripwires.map((t) => [t.id, t]));
    expect(byId.a?.params).toMatchObject({ limit: '2027-03-01' });
    expect(byId.c?.params).toMatchObject({ threshold: 30 });
    expect(byId.r?.params).toMatchObject({ date: '2027-03-31' });
    expect(byId.s?.params).toEqual(statusSpec.params);
  });
  test('untripped tripwires are not touched', () => {
    const d = tripped();
    const r = respond(d, { action: 'reaffirm', by: 'p', note: 'n', now: LATER });
    expect(r.tripwires[4]).toBe(d.tripwires[4]);
  });
  test('revise is logged as revised', () =>
    expect(respond(tripped(), { action: 'revise', by: 'p', note: 'changed plan', now: LATER }).history[0]?.type).toBe('revised'));
  test('supersede is terminal and links the new page', () => {
    const r = respond(tripped(), { action: 'supersede', by: 'p', note: 'Replaced', supersededBy: '999', now: LATER });
    expect(r).toMatchObject({ health: 'superseded', supersededBy: '999' });
    expect(() => respond(r, { action: 'reaffirm', by: 'p', note: 'x', now: LATER })).toThrow('already superseded');
  });
  test('note is required', () => expect(() => respond(tripped(), { action: 'reaffirm', by: 'p', note: '  ', now: LATER })).toThrow('note'));
});

describe('addHistory', () => {
  test('newest first and capped', () => {
    let h: HistoryEntry[] = [];
    for (let i = 0; i < LIMITS.maxHistory + 5; i++) h = addHistory(h, { at: String(i), by: 'system', type: 'tripped', detail: String(i) });
    expect(h).toHaveLength(LIMITS.maxHistory);
    expect(h[0]?.at).toBe(String(LIMITS.maxHistory + 4));
  });
});

describe('validation', () => {
  test('isIsoDate', () => {
    expect(isIsoDate('2027-02-01')).toBe(true);
    expect(isIsoDate('2027-02-30')).toBe(false);
    expect(isIsoDate('2027-2-1')).toBe(false);
    expect(isIsoDate(20270201)).toBe(false);
  });
  test('decision fields ok', () =>
    expect(validateDecisionFields({ title: 'Launch in Q2', ownerId: '64121fdfc35660c269ba4dae', decidedOn: '2026-09-12' })).toEqual({ ok: true }));
  test('decision fields errors', () => {
    const r = validateDecisionFields({ title: ' ', ownerId: 'x', decidedOn: 'yesterday' });
    expect(r).toEqual({ ok: false, errors: { title: expect.any(String), ownerId: expect.any(String), decidedOn: expect.any(String) } });
  });
  test('title too long', () => {
    const r = validateDecisionFields({ title: 'x'.repeat(LIMITS.maxTitle + 1), ownerId: '64121fdfc35660c269ba4dae', decidedOn: '2026-09-12' });
    expect(r.ok).toBe(false);
  });
  test.each([dateSpec, statusSpec, countSpec, reviewSpec])('valid %s', (spec) =>
    expect(validateTripwire('Payments epic ships by 1 Feb', spec, 0)).toEqual({ ok: true }));
  test('bad issue key', () => {
    const r = validateTripwire('x', { kind: 'issue_date', params: { issueKey: 'msd 12', field: 'duedate', limit: '2027-02-01' } }, 0);
    expect(r).toEqual({ ok: false, errors: { issueKey: expect.any(String) } });
  });
  test('bad date, field', () => {
    const r = validateTripwire('x', { kind: 'issue_date', params: { issueKey: 'MSD-1', field: 'created', limit: 'soon' } }, 0);
    expect(r.ok === false && Object.keys(r.errors).sort()).toEqual(['field', 'limit']);
  });
  test('status list rules', () => {
    expect(validateTripwire('x', { kind: 'issue_status', params: { issueKey: 'MSD-1', badStatuses: [] } }, 0).ok).toBe(false);
    expect(validateTripwire('x', { kind: 'issue_status', params: { issueKey: 'BAD', badStatuses: ['Done'] } }, 0).ok).toBe(false);
    expect(validateTripwire('x', { kind: 'issue_status', params: { issueKey: 'MSD-1', badStatuses: ['x'.repeat(61)] } }, 0).ok).toBe(false);
  });
  test('jql rules', () => {
    expect(validateTripwire('x', { kind: 'jql_count', params: { jql: '', operator: 'gt', threshold: 1 } }, 0).ok).toBe(false);
    expect(validateTripwire('x', { kind: 'jql_count', params: { jql: 'x'.repeat(LIMITS.maxJql + 1), operator: 'gt', threshold: 1 } }, 0).ok).toBe(false);
    expect(validateTripwire('x', { kind: 'jql_count', params: { jql: 'a', operator: 'eq', threshold: 1 } }, 0).ok).toBe(false);
    expect(validateTripwire('x', { kind: 'jql_count', params: { jql: 'a', operator: 'gt', threshold: 1.5 } }, 0).ok).toBe(false);
  });
  test('review date rule', () => expect(validateTripwire('x', { kind: 'review_date', params: { date: '' } }, 0).ok).toBe(false));
  test('statement rules and cap', () => {
    expect(validateTripwire('', reviewSpec, 0).ok).toBe(false);
    expect(validateTripwire('x'.repeat(LIMITS.maxStatement + 1), reviewSpec, 0).ok).toBe(false);
    expect(validateTripwire('x', reviewSpec, LIMITS.maxTripwires)).toEqual({ ok: false, errors: { statement: expect.stringContaining('up to') } });
  });
  test('unknown kind / missing spec', () => {
    expect(validateTripwire('x', { kind: 'weather' }, 0)).toEqual({ ok: false, errors: { kind: expect.any(String) } });
    expect(validateTripwire('x', null, 0)).toEqual({ ok: false, errors: { kind: expect.any(String) } });
  });
});
