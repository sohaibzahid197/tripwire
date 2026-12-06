jest.mock('@forge/api', () => ({
  // Build a plain string path, URL-encoding interpolated values the way Forge's route does.
  route: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, s, i) => acc + s + (i < values.length ? encodeURIComponent(String(values[i])) : ''), ''),
}));

import { DecisionService, issueKeysOf } from '../src/services/decisions';
import { FakeAtlassian } from './fakeAtlassian';
import { withRetry, toAppError, AppError } from '../src/adapters/http';
import { fetchIssues, countJql, getIssueLinks, upsertIssueLink, getIssueFacts } from '../src/adapters/jira';
import { searchDecisionPages, canViewPage } from '../src/adapters/confluence';
import type { TripwireSpec } from '../src/domain/types';

const OWNER = '64121fdfc35660c269ba4dae';
const FIELDS = { title: 'Launch Atlas in Q2', ownerId: OWNER, decidedOn: '2026-09-12' };
const dateSpec: TripwireSpec = { kind: 'issue_date', params: { issueKey: 'MSD-12', field: 'duedate', limit: '2027-02-01' } };

function setup() {
  const fake = new FakeAtlassian();
  fake.addPage('100', 'Launch decision');
  fake.addIssue({ key: 'MSD-12', duedate: '2027-01-28', summary: 'Payments epic' });
  fake.addIssue({ key: 'MSD-30', status: 'In Progress' });
  let n = 0;
  const svc = new DecisionService({ app: fake, now: () => new Date('2026-12-05T10:00:00Z'), newId: () => `t${++n}` });
  return { fake, svc };
}
const labels = (f: FakeAtlassian, id = '100') => [...f.pages.get(id)!.labels].sort();

describe('DecisionService', () => {
  test('create stores the property, adds labels, records history', async () => {
    const { fake, svc } = setup();
    const d = await svc.create('100', FIELDS, OWNER);
    expect(d).toMatchObject({ id: 'dec_100', health: 'healthy', title: 'Launch Atlas in Q2', tripwires: [] });
    expect(d.history[0]).toMatchObject({ type: 'created', by: OWNER });
    expect(await svc.load('100')).toEqual(d);
    expect(labels(fake)).toEqual(['tripwire-decision', 'tripwire-healthy']);
  });

  test('create rejects invalid fields and duplicates', async () => {
    const { svc } = setup();
    await expect(svc.create('100', { ...FIELDS, title: '' }, OWNER)).rejects.toMatchObject({ code: 'validation' });
    await svc.create('100', FIELDS, OWNER);
    await expect(svc.create('100', FIELDS, OWNER)).rejects.toMatchObject({ code: 'conflict' });
  });

  test('load returns null for a page without a decision', async () => {
    const { svc } = setup();
    expect(await svc.load('100')).toBeNull();
  });

  test('addTripwire records baseline, writes issue link, stays healthy', async () => {
    const { fake, svc } = setup();
    await svc.create('100', FIELDS, OWNER);
    const d = await svc.addTripwire('100', 'Payments epic ships by 1 Feb', dateSpec, OWNER);
    expect(d.tripwires[0]).toMatchObject({ id: 't1', state: 'ok', baseline: { value: '2027-01-28' } });
    expect(d.health).toBe('healthy');
    expect(fake.issueProps.get('MSD-12/tripwire-links')).toEqual({
      decisions: [{ id: 'dec_100', pageId: '100', title: 'Launch Atlas in Q2', health: 'healthy', tripwireIds: ['t1'] }],
    });
  });

  test('a tripwire that is already broken starts tripped and makes the decision at risk', async () => {
    const { fake, svc } = setup();
    fake.addIssue({ key: 'MSD-12', duedate: '2027-03-01' });
    await svc.create('100', FIELDS, OWNER);
    const d = await svc.addTripwire('100', 'Ships by 1 Feb', dateSpec, OWNER);
    expect(d.tripwires[0]).toMatchObject({ state: 'tripped', trippedAt: '2026-12-05T10:00:00.000Z' });
    expect(d.health).toBe('at_risk');
    expect(labels(fake)).toEqual(['tripwire-at-risk', 'tripwire-decision']);
    expect((fake.issueProps.get('MSD-12/tripwire-links') as { decisions: Array<{ health: string }> }).decisions[0]?.health).toBe('at_risk');
  });

  test('addTripwire validates input and needs an existing decision', async () => {
    const { svc } = setup();
    await expect(svc.addTripwire('100', 'x', dateSpec, OWNER)).rejects.toMatchObject({ code: 'not_found' });
    await svc.create('100', FIELDS, OWNER);
    await expect(svc.addTripwire('100', '', dateSpec, OWNER)).rejects.toMatchObject({ code: 'validation' });
  });

  test('unknown issue gives an unknown tripwire, not a failure', async () => {
    const { svc } = setup();
    await svc.create('100', FIELDS, OWNER);
    const d = await svc.addTripwire('100', 'x', { kind: 'issue_status', params: { issueKey: 'NOPE-1', badStatuses: ['Cancelled'] } }, OWNER);
    expect(d.tripwires[0]).toMatchObject({ state: 'unknown' });
    expect(d.health).toBe('healthy');
  });

  test('removeTripwire removes the issue link (property deleted when empty)', async () => {
    const { fake, svc } = setup();
    await svc.create('100', FIELDS, OWNER);
    await svc.addTripwire('100', 'Ships by 1 Feb', dateSpec, OWNER);
    const d = await svc.removeTripwire('100', 't1', OWNER);
    expect(d.tripwires).toHaveLength(0);
    expect(d.history[0]?.type).toBe('tripwire_removed');
    expect(fake.issueProps.has('MSD-12/tripwire-links')).toBe(false);
    await expect(svc.removeTripwire('100', 't1', OWNER)).rejects.toMatchObject({ code: 'not_found' });
  });

  test('issue links keep other decisions on the same issue', async () => {
    const { fake, svc } = setup();
    fake.addPage('200', 'Other');
    await svc.create('100', FIELDS, OWNER);
    await svc.create('200', { ...FIELDS, title: 'Other decision' }, OWNER);
    await svc.addTripwire('100', 'a', dateSpec, OWNER);
    await svc.addTripwire('200', 'b', dateSpec, OWNER);
    await svc.removeTripwire('100', 't1', OWNER);
    expect((fake.issueProps.get('MSD-12/tripwire-links') as { decisions: Array<{ id: string }> }).decisions.map((x) => x.id)).toEqual(['dec_200']);
  });

  test('updateFields renames and refreshes issue link titles', async () => {
    const { fake, svc } = setup();
    await svc.create('100', FIELDS, OWNER);
    await svc.addTripwire('100', 'a', dateSpec, OWNER);
    await svc.updateFields('100', { ...FIELDS, title: 'Launch Atlas in Q3' }, OWNER);
    expect((fake.issueProps.get('MSD-12/tripwire-links') as { decisions: Array<{ title: string }> }).decisions[0]?.title).toBe('Launch Atlas in Q3');
    await expect(svc.updateFields('100', { ...FIELDS, decidedOn: 'x' }, OWNER)).rejects.toMatchObject({ code: 'validation' });
  });

  test('respond reaffirms, swaps labels; supersede is terminal', async () => {
    const { fake, svc } = setup();
    fake.addIssue({ key: 'MSD-12', duedate: '2027-03-01' });
    await svc.create('100', FIELDS, OWNER);
    await svc.addTripwire('100', 'Ships by 1 Feb', dateSpec, OWNER);
    const r = await svc.respond('100', { action: 'reaffirm', by: OWNER, note: 'Still OK with March', newLimits: { t1: '2027-03-15' } });
    expect(r.health).toBe('healthy');
    expect(labels(fake)).toEqual(['tripwire-decision', 'tripwire-healthy']);
    await expect(svc.respond('100', { action: 'reaffirm', by: OWNER, note: ' ' })).rejects.toMatchObject({ code: 'validation' });
    const s = await svc.respond('100', { action: 'supersede', by: OWNER, note: 'Replaced', supersededBy: '200' });
    expect(s.health).toBe('superseded');
    expect(labels(fake)).toEqual(['tripwire-decision', 'tripwire-superseded']);
    await expect(svc.respond('100', { action: 'reaffirm', by: OWNER, note: 'x' })).rejects.toMatchObject({ code: 'validation' });
    await expect(svc.addTripwire('100', 'x', dateSpec, OWNER)).rejects.toMatchObject({ code: 'validation' });
  });

  test('mutate retries on version conflict and keeps both changes', async () => {
    const { fake, svc } = setup();
    await svc.create('100', FIELDS, OWNER);
    fake.conflictsToInject = 2;
    const d = await svc.addTripwire('100', 'a', dateSpec, OWNER);
    expect(d.tripwires).toHaveLength(1);
    fake.conflictsToInject = 5;
    await expect(svc.addTripwire('100', 'b', dateSpec, OWNER)).rejects.toMatchObject({ code: 'conflict' });
  });

  test('mutate skips the write when nothing changed', async () => {
    const { fake, svc } = setup();
    await svc.create('100', FIELDS, OWNER);
    const before = fake.calls.length;
    await svc.mutate('100', (d) => d);
    expect(fake.calls.slice(before).filter((c) => c.startsWith('PUT'))).toHaveLength(0);
  });

  test('preview validates and evaluates without saving', async () => {
    const { svc } = setup();
    expect(await svc.preview(dateSpec)).toMatchObject({ state: 'ok', label: 'Due 28 Jan 2027 · limit 1 Feb 2027' });
    await expect(svc.preview({ kind: 'issue_date', params: { issueKey: 'bad', field: 'duedate', limit: '2027-02-01' } })).rejects.toBeInstanceOf(AppError);
  });

  test('issueKeysOf groups tripwire ids by issue', () => {
    const map = issueKeysOf({
      tripwires: [
        { ...dateSpec, id: 'a', statement: '', state: 'ok' },
        { kind: 'issue_status', params: { issueKey: 'MSD-12', badStatuses: ['x'] }, id: 'b', statement: '', state: 'ok' },
        { kind: 'review_date', params: { date: '2027-01-01' }, id: 'c', statement: '', state: 'ok' },
      ],
    });
    expect([...map.entries()]).toEqual([['MSD-12', ['a', 'b']]]);
  });
});

describe('adapters', () => {
  test('fetchIssues batches, and falls back one-by-one when a key is missing', async () => {
    const { fake } = setup();
    const m = await fetchIssues(fake, ['MSD-12', 'MSD-30', 'GONE-1', 'MSD-12']);
    expect(m.get('MSD-12')).toMatchObject({ found: true, dueDate: '2027-01-28' });
    expect(m.get('MSD-30')).toMatchObject({ found: true, status: 'In Progress' });
    expect(m.get('GONE-1')).toMatchObject({ found: false, reason: 'not_found' });
  });

  test('fetchIssues maps upstream errors to error observations', async () => {
    const { fake } = setup();
    fake.failNext = { match: /search\/jql/, status: 403 };
    expect((await fetchIssues(fake, ['MSD-12'])).get('MSD-12')).toMatchObject({ found: false, reason: 'no_access' });
  });

  test('getIssueFacts returns summary or null', async () => {
    const { fake } = setup();
    expect(await getIssueFacts(fake, 'MSD-12')).toMatchObject({ summary: 'Payments epic', dueDate: '2027-01-28' });
    expect(await getIssueFacts(fake, 'NOPE-1')).toBeNull();
  });

  test('countJql returns count or a readable failure', async () => {
    const { fake } = setup();
    fake.counts.set('priority = P1', 7);
    expect(await countJql(fake, 'priority = P1')).toEqual({ kind: 'count', ok: true, count: 7 });
    expect(await countJql(fake, 'nonsense ===')).toMatchObject({ ok: false, message: expect.stringContaining('JQL') });
  });

  test('issue link helpers are no-ops when unchanged', async () => {
    const { fake } = setup();
    const link = { id: 'd', pageId: '1', title: 't', health: 'healthy' as const, tripwireIds: ['x'] };
    await upsertIssueLink(fake, 'MSD-12', link);
    const writes = fake.calls.filter((c) => c.startsWith('PUT')).length;
    await upsertIssueLink(fake, 'MSD-12', link);
    expect(fake.calls.filter((c) => c.startsWith('PUT')).length).toBe(writes);
    expect(await getIssueLinks(fake, 'MSD-30')).toEqual({ decisions: [] });
  });

  test('searchDecisionPages filters by labels and pages', async () => {
    const { fake, svc } = setup();
    for (const id of ['200', '300', '400']) fake.addPage(id);
    for (const id of ['100', '200', '300']) await svc.create(id, FIELDS, OWNER);
    fake.addIssue({ key: 'MSD-12', duedate: '2027-05-01' });
    await svc.addTripwire('300', 'x', dateSpec, OWNER);
    const all = await searchDecisionPages(fake, { limit: 2 });
    expect(all.pages).toHaveLength(2);
    expect(all.next).toBe(2);
    expect((await searchDecisionPages(fake, { start: 2, limit: 2 })).next).toBeNull();
    expect((await searchDecisionPages(fake, { health: 'at_risk' })).pages.map((p) => p.id)).toEqual(['300']);
  });

  test('canViewPage', async () => {
    const { fake } = setup();
    expect(await canViewPage(fake, '100')).toBe(true);
    expect(await canViewPage(fake, '999')).toBe(false);
    fake.failNext = { match: /pages\/100$/, status: 400 };
    await expect(canViewPage(fake, '100')).rejects.toBeInstanceOf(AppError);
  });

  test('withRetry retries 429/5xx with back-off and Retry-After', async () => {
    const waits: number[] = [];
    const statuses = [429, 503, 200];
    const call = jest.fn(async () => {
      const status = statuses.shift()!;
      return { ok: status === 200, status, json: async () => ({}), text: async () => '', headers: { get: (n: string) => (n === 'Retry-After' && status === 429 ? '2' : null) } };
    });
    const r = await withRetry(call, { sleep: async (ms) => void waits.push(ms) });
    expect(r.status).toBe(200);
    expect(waits).toEqual([2000, 1000]);
  });

  test('toAppError maps statuses to safe messages', async () => {
    const mk = (status: number, body: unknown = {}) => ({ ok: false, status, json: async () => body, text: async () => '' });
    expect((await toAppError(mk(404), 'X')).code).toBe('not_found');
    expect((await toAppError(mk(403), 'X')).code).toBe('no_access');
    expect((await toAppError(mk(409), 'X')).retryable).toBe(true);
    expect((await toAppError(mk(429), 'X')).code).toBe('rate_limited');
    expect((await toAppError(mk(400, { errorMessages: ['Field foo does not exist'] }), 'JQL')).userMessage).toBe('JQL: Field foo does not exist');
    expect((await toAppError(mk(500), 'X')).code).toBe('upstream');
  });
});
