jest.mock('@forge/api', () => ({
  route: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, s, i) => acc + s + (i < values.length ? encodeURIComponent(String(values[i])) : ''), ''),
}));

import { DecisionService } from '../src/services/decisions';
import { EngineService, revisitDescription } from '../src/services/engine';
import { FakeAtlassian } from './fakeAtlassian';
import type { TripwireSpec } from '../src/domain/types';

const OWNER = 'owner-1';
const FIELDS = { title: 'Launch Atlas in Q2', ownerId: OWNER, decidedOn: '2026-09-12' };
const dateSpec: TripwireSpec = { kind: 'issue_date', params: { issueKey: 'MSD-12', field: 'duedate', limit: '2027-02-01' } };

async function setup() {
  const fake = new FakeAtlassian();
  fake.addPage('100');
  fake.addIssue({ key: 'MSD-12', duedate: '2027-01-28' });
  let n = 0;
  let clock = new Date('2026-12-05T10:00:00Z');
  const deps = { app: fake, now: () => clock, newId: () => `id${++n}` };
  const svc = new DecisionService(deps);
  const engine = new EngineService(deps);
  await svc.create('100', FIELDS, OWNER);
  await svc.addTripwire('100', 'Payments epic ships by 1 Feb', dateSpec, OWNER);
  return { fake, svc, engine, tick: (iso: string) => (clock = new Date(iso)) };
}

describe('EngineService', () => {
  test('healthy decision: check records time, no Revisit item', async () => {
    const { fake, engine, svc } = await setup();
    const r = await engine.checkDecision('100');
    expect(r).toMatchObject({ health: 'healthy', newlyTripped: 0 });
    expect((await svc.load('100'))!.lastCheckedAt).toBe('2026-12-05T10:00:00.000Z');
    expect(fake.created).toHaveLength(0);
  });

  test('US3: due date slips -> tripped with evidence, at risk, exactly one Revisit item', async () => {
    const { fake, engine, svc, tick } = await setup();
    fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    tick('2026-12-05T11:00:00Z');
    const r = await engine.checkDecision('100');
    expect(r).toMatchObject({ health: 'at_risk', newlyTripped: 1, revisitIssueKey: 'MSD-901' });
    const d = (await svc.load('100'))!;
    const trip = d.history.find((h) => h.type === 'tripped')!;
    expect(trip.detail).toBe('Due date 14 Feb 2027 is after the limit 1 Feb 2027 (was: Due 28 Jan 2027 · limit 1 Feb 2027)');
    expect(d.history[0]!.type).toBe('revisit_created');
    expect(fake.created[0]!.fields).toMatchObject({ summary: 'Revisit: Launch Atlas in Q2', assignee: { accountId: OWNER }, issuetype: { id: '10002' } });
    expect(fake.links).toEqual([['MSD-901', 'MSD-12']]);
    expect([...fake.pages.get('100')!.labels].sort()).toEqual(['tripwire-at-risk', 'tripwire-decision']);

    // Second run: nothing new.
    tick('2026-12-05T12:00:00Z');
    const r2 = await engine.checkDecision('100');
    expect(r2).toMatchObject({ newlyTripped: 0, revisitIssueKey: 'MSD-901' });
    expect(fake.created).toHaveLength(1);
  });

  test('a closed Revisit item is replaced by a new one while still at risk', async () => {
    const { fake, engine } = await setup();
    fake.issues.get('MSD-12')!.duedate = '2027-03-01';
    await engine.checkDecision('100');
    fake.issues.get('MSD-901')!.resolution = 'Done';
    const r = await engine.checkDecision('100');
    expect(r.revisitIssueKey).toBe('MSD-902');
    expect(fake.created).toHaveLength(2);
  });

  test('unassignable owner: item is created unassigned', async () => {
    const { fake, engine } = await setup();
    fake.rejectAssignee = true;
    fake.issues.get('MSD-12')!.duedate = '2027-03-01';
    const r = await engine.checkDecision('100');
    expect(r.revisitIssueKey).toBe('MSD-901');
    expect(fake.created[0]!.fields.assignee).toBeUndefined();
  });

  test('no usable issue type: records an error and releases the claim', async () => {
    const { fake, engine, svc } = await setup();
    fake.issueTypes = [];
    fake.issues.get('MSD-12')!.duedate = '2027-03-01';
    const r = await engine.checkDecision('100');
    expect(r.revisitIssueKey).toBeUndefined();
    expect((await svc.load('100'))!.lastError).toBe("Can't create work items in MSD");
  });

  test('review-date only decision has no project: error recorded, no item', async () => {
    const fake = new FakeAtlassian();
    fake.addPage('200');
    const deps = { app: fake, now: () => new Date('2027-05-01T00:00:00Z'), newId: () => 'x' };
    const svc = new DecisionService(deps);
    await svc.create('200', FIELDS, OWNER);
    await svc.addTripwire('200', 'Review in spring', { kind: 'review_date', params: { date: '2027-04-01' } }, OWNER);
    const r = await new EngineService(deps).checkDecision('200');
    expect(r.health).toBe('needs_review');
    expect(fake.created).toHaveLength(0);
  });

  test('missing decision throws not_found', async () => {
    const { engine } = await setup();
    await expect(engine.checkDecision('999')).rejects.toMatchObject({ code: 'not_found' });
  });

  test('runAll checks every decision page and counts trips', async () => {
    const { fake, engine } = await setup();
    fake.issues.get('MSD-12')!.duedate = '2027-03-01';
    const s = await engine.runAll();
    expect(s).toMatchObject({ checked: 1, tripped: 1, revisits: 1, errors: 0, next: null });
    const again = await engine.runAll();
    expect(again).toMatchObject({ checked: 1, tripped: 0, revisits: 0 });
  });

  test('runAll stops at the time budget and returns a cursor', async () => {
    const { engine } = await setup();
    const s = await engine.runAll({ budgetMs: -1 });
    expect(s).toMatchObject({ checked: 0, next: 0 });
  });

  test('revisit description links back to the page', () => {
    const doc = JSON.stringify(revisitDescription({ title: 'T', decidedOn: '2026-01-02', pageId: '1' } as never, [], 'https://x/p'));
    expect(doc).toContain('https://x/p');
    expect(doc).toContain('2 Jan 2026');
  });
});

describe('Respond closes the Revisit item (US4)', () => {
  async function atRisk() {
    const s = await setup();
    s.fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    await s.engine.checkDecision('100');
    return s;
  }

  test('reaffirm with a new limit: healthy, item commented and closed, link cleared', async () => {
    const { fake, svc, engine } = await atRisk();
    const d0 = (await svc.load('100'))!;
    const tid = d0.tripwires[0]!.id;
    const d = await svc.respond('100', { action: 'reaffirm', by: OWNER, note: 'Slip is fine', newLimits: { [tid]: '2027-03-01' } });
    expect(d.health).toBe('healthy');
    expect(d.revisitIssueKey).toBeUndefined();
    expect(d.history[0]).toMatchObject({ type: 'revisit_closed', detail: 'Closed MSD-901' });
    expect(d.history[1]).toMatchObject({ type: 'reaffirmed', by: OWNER, detail: 'Slip is fine' });
    expect(fake.comments).toEqual([['MSD-901', 'Reaffirmed in Tripwire: Slip is fine']]);
    expect(fake.issues.get('MSD-901')!.resolution).toBe('Done');
    expect(d.tripwires[0]).toMatchObject({ state: 'ok', params: { limit: '2027-03-01' } });
    // Next check stays healthy under the new limit.
    expect((await engine.checkDecision('100')).health).toBe('healthy');
    expect(fake.created).toHaveLength(1);
  });

  test('reaffirm without a new limit resets the baseline and returns to healthy', async () => {
    const { svc } = await atRisk();
    const d = await svc.respond('100', { action: 'reaffirm', by: OWNER, note: 'ok' });
    expect(d.health).toBe('healthy');
  });

  test('no Done transition: item only commented, link still cleared', async () => {
    const { fake, svc } = await atRisk();
    fake.doneTransition = false;
    const d = await svc.respond('100', { action: 'revise', by: OWNER, note: 'Moved scope' });
    expect(d.history[0]!.detail).toBe("Commented on MSD-901 (couldn't move it to Done)");
    expect(fake.issues.get('MSD-901')!.resolution).toBeNull();
  });

  test('supersede closes the item and makes the decision terminal', async () => {
    const { fake, svc } = await atRisk();
    const d = await svc.respond('100', { action: 'supersede', by: OWNER, note: 'New plan', supersededBy: 'Launch in Q3' });
    expect(d).toMatchObject({ health: 'superseded', supersededBy: 'Launch in Q3' });
    expect(fake.comments[0]![1]).toBe('Superseded in Tripwire: New plan');
    await expect(svc.respond('100', { action: 'reaffirm', by: OWNER, note: 'x' })).rejects.toMatchObject({ code: 'validation' });
  });

  test('empty note is rejected', async () => {
    const { svc } = await atRisk();
    await expect(svc.respond('100', { action: 'reaffirm', by: OWNER, note: '  ' })).rejects.toMatchObject({ code: 'validation' });
  });

  test('review round 1: reaffirm without a new limit does not trip again on the same value', async () => {
    const { fake, engine, svc, tick } = await setup();
    fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    await engine.checkDecision('100');
    const id = (await svc.load('100'))!.tripwires[0]!.id;
    await svc.respond('100', { action: 'reaffirm', by: OWNER, note: 'Two weeks late is fine' });
    tick('2026-12-05T13:00:00Z');
    expect(await engine.checkDecision('100')).toMatchObject({ health: 'healthy', newlyTripped: 0 });
    // A new slip trips it again.
    fake.issues.get('MSD-12')!.duedate = '2027-03-01';
    tick('2026-12-05T14:00:00Z');
    expect(await engine.checkDecision('100')).toMatchObject({ health: 'at_risk', newlyTripped: 1 });
    expect((await svc.load('100'))!.tripwires.find((t) => t.id === id)!.state).toBe('tripped');
  });

  test('review round 1: an invalid new limit is rejected instead of dropping the assumption', async () => {
    const { fake, engine, svc } = await setup();
    fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    await engine.checkDecision('100');
    const id = (await svc.load('100'))!.tripwires[0]!.id;
    await expect(svc.respond('100', { action: 'reaffirm', by: OWNER, note: 'x', newLimits: { [id]: 'tomorrow' } })).rejects.toMatchObject({ code: 'validation' });
    expect((await svc.load('100'))!.tripwires).toHaveLength(1);
  });

  test('review round 1: a 5xx on creating the Revisit item is not retried (no duplicates)', async () => {
    const { fake, engine, svc } = await setup();
    fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    fake.failNext = { match: /\/rest\/api\/3\/issue$/, status: 502 };
    await engine.checkDecision('100');
    expect(fake.created).toHaveLength(0);
    expect((await svc.load('100'))!.revisitIssueKey).toBeUndefined();
  });

  test('review round 2: a read failure after reaffirm does not re-trip the same value', async () => {
    const { fake, engine, svc, tick } = await setup();
    fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    await engine.checkDecision('100');
    await svc.respond('100', { action: 'reaffirm', by: OWNER, note: 'ok' });
    const created = fake.created.length;
    fake.issues.delete('MSD-12');
    tick('2026-12-05T13:00:00Z');
    await engine.checkDecision('100');
    fake.addIssue({ key: 'MSD-12', duedate: '2027-02-14' });
    tick('2026-12-05T14:00:00Z');
    expect(await engine.checkDecision('100')).toMatchObject({ health: 'healthy', newlyTripped: 0 });
    expect(fake.created.length).toBe(created);
  });

  test('demo recording: the same response sent twice is saved once', async () => {
    const { fake, engine, svc } = await setup();
    fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    await engine.checkDecision('100');
    await svc.respond('100', { action: 'reaffirm', by: OWNER, note: 'Accept the slip' });
    await svc.respond('100', { action: 'reaffirm', by: OWNER, note: 'Accept the slip' });
    const d = (await svc.load('100'))!;
    expect(d.history.filter((h) => h.type === 'reaffirmed')).toHaveLength(1);
  });

  test('review round 3: after a read failure, the same reaffirmed value comes back as ok, not "can\'t check"', async () => {
    const { fake, engine, svc, tick } = await setup();
    fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    await engine.checkDecision('100');
    await svc.respond('100', { action: 'reaffirm', by: OWNER, note: 'ok' });
    fake.issues.delete('MSD-12');
    tick('2026-12-05T13:00:00Z');
    await engine.checkDecision('100');
    expect((await svc.load('100'))!.tripwires[0]!.state).toBe('unknown');
    fake.addIssue({ key: 'MSD-12', duedate: '2027-02-14' });
    tick('2026-12-05T14:00:00Z');
    await engine.checkDecision('100');
    const t = (await svc.load('100'))!.tripwires[0]!;
    expect(t.state).toBe('ok');
    expect(t.message).toBeUndefined();
  });

  test('review round 3: a value that recovers and then slips back to the reaffirmed date trips again', async () => {
    const { fake, engine, svc, tick } = await setup();
    fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    await engine.checkDecision('100');
    await svc.respond('100', { action: 'reaffirm', by: OWNER, note: 'ok' });
    fake.issues.get('MSD-12')!.duedate = '2027-01-20';
    tick('2026-12-05T13:00:00Z');
    await engine.checkDecision('100');
    fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    tick('2026-12-05T14:00:00Z');
    expect(await engine.checkDecision('100')).toMatchObject({ health: 'at_risk', newlyTripped: 1 });
  });

  test('review round 3: a reaffirm with a new limit that still breaks trips again', async () => {
    const { fake, engine, svc, tick } = await setup();
    fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    await engine.checkDecision('100');
    const tid = (await svc.load('100'))!.tripwires[0]!.id;
    await svc.respond('100', { action: 'reaffirm', by: OWNER, note: 'new limit', newLimits: { [tid]: '2027-02-10' } });
    tick('2026-12-05T13:00:00Z');
    expect(await engine.checkDecision('100')).toMatchObject({ health: 'at_risk', newlyTripped: 1 });
  });

  test('review round 3: an assumption written straight into the page property is not read as the app', async () => {
    const fake = new FakeAtlassian();
    fake.addPage('100');
    fake.addIssue({ key: 'MSD-12', duedate: '2027-01-28' });
    fake.addIssue({ key: 'HR-1', duedate: '2027-05-01' });
    const store = new Map<string, string[]>();
    const targets = { get: async (k: string) => store.get(k), set: async (k: string, v: string[]) => void store.set(k, v) };
    let n = 0;
    const deps = { app: fake, now: () => new Date('2026-12-05T10:00:00Z'), newId: () => `id${++n}`, targets };
    const svc = new DecisionService(deps);
    const engine = new EngineService(deps);
    await svc.create('100', FIELDS, OWNER);
    await svc.addTripwire('100', 'Payments epic ships by 1 Feb', dateSpec, OWNER);
    expect(store.get('100')).toEqual(['issue:MSD-12']);
    // An editor PUTs a tripwire on a hidden issue through the REST API.
    await svc.mutate('100', (d) => ({
      ...d,
      tripwires: [...d.tripwires, { ...d.tripwires[0]!, id: 'evil', params: { issueKey: 'HR-1', field: 'duedate', limit: '2027-01-01' } } as typeof d.tripwires[0]],
    }));
    await engine.checkDecision('100');
    const evil = (await svc.load('100'))!.tripwires.find((t) => t.id === 'evil')!;
    expect(evil.state).toBe('unknown');
    expect(evil.last?.value).toBeNull();
    expect(fake.created).toHaveLength(0);
  });

  test('review round 3: a decision from before the target check is pinned on its first run', async () => {
    const { svc, engine } = await setup();
    const store = new Map<string, string[]>();
    const targets = { get: async (k: string) => store.get(k), set: async (k: string, v: string[]) => void store.set(k, v) };
    const e2 = new EngineService({ ...(engine as unknown as { deps: object }).deps, targets } as never);
    expect(await e2.checkDecision('100')).toMatchObject({ health: 'healthy' });
    expect(store.get('100')).toEqual(['issue:MSD-12']);
    expect((await svc.load('100'))!.tripwires[0]!.state).toBe('ok');
  });
});

