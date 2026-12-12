const appContext = { installation: { contexts: [] as string[] } };
jest.mock('@forge/api', () => ({
  __esModule: true,
  default: {},
  route: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, s, i) => acc + s + (i < values.length ? encodeURIComponent(String(values[i])) : ''), ''),
  getAppContext: () => appContext,
}));
jest.mock('@forge/kvs', () => ({ kvs: { get: jest.fn(), set: jest.fn(), delete: jest.fn() } }));

import { sanitizeDecision } from '../src/domain/validate';
import { DecisionService } from '../src/services/decisions';
import { EngineService, claimIsStale } from '../src/services/engine';
import { DemoService, STEPS, DEMO_PROJECT_NAME, type DemoState } from '../src/services/demo';
import { installProduct } from '../src/index';
import { FakeAtlassian } from './fakeAtlassian';
import type { TripwireSpec } from '../src/domain/types';

const OWNER = 'owner-account-1';
const dateSpec: TripwireSpec = { kind: 'issue_date', params: { issueKey: 'MSD-12', field: 'duedate', limit: '2027-02-01' } };

function memRevisits() {
  const m = new Map<string, string>();
  return { m, store: { get: async (p: string) => m.get(p), set: async (p: string, k: string) => void m.set(p, k) } };
}

async function setup() {
  const fake = new FakeAtlassian();
  fake.addPage('100');
  fake.addIssue({ key: 'MSD-12', duedate: '2027-01-28' });
  let clock = new Date('2026-12-06T10:00:00Z');
  let n = 0;
  const rev = memRevisits();
  const deps = { app: fake, now: () => clock, newId: () => `id${++n}`, revisits: rev.store };
  const svc = new DecisionService(deps);
  await svc.create('100', { title: 'Launch Atlas', ownerId: OWNER, decidedOn: '2026-11-01' }, OWNER);
  await svc.addTripwire('100', 'Payments by 1 Feb', dateSpec, OWNER);
  return { fake, svc, engine: new EngineService(deps), rev, tick: (iso: string) => (clock = new Date(iso)) };
}

describe('QA fixes', () => {
  test('stored decisions are sanitised: forged revisit keys and invalid tripwires dropped', () => {
    const base = { v: 1, id: 'd', pageId: '1', title: 't', ownerId: OWNER, decidedOn: '2026-01-01', health: 'healthy', history: [] };
    const good = { id: 'a', statement: 's', state: 'ok', ...dateSpec };
    const bad = { id: 'b', statement: 's', state: 'ok', kind: 'issue_date', params: { issueKey: 'X) OR project = HR', field: 'duedate', limit: '2027-01-01' } };
    const d = sanitizeDecision({ ...base, tripwires: [good, bad], revisitIssueKey: 'HR-1") OR 1=1' })!;
    expect(d.tripwires.map((t) => t.id)).toEqual(['a']);
    expect(d.revisitIssueKey).toBeUndefined();
    expect(sanitizeDecision({ ...base, tripwires: [], revisitIssueKey: 'pending:abc:1796500000000' })!.revisitIssueKey).toBe('pending:abc:1796500000000');
    expect(sanitizeDecision({ title: 'old poc' })).toBeNull();
    expect(sanitizeDecision(null)).toBeNull();
  });

  test('respond never touches an issue Tripwire did not create', async () => {
    const { fake, svc, rev } = await setup();
    fake.addIssue({ key: 'HR-7', summary: 'Salary review' });
    // Someone writes a foreign key into the page property directly.
    const page = fake.pages.get('100')!;
    const prop = [...page.props.values()][0]!;
    prop.value = { ...(prop.value as object), revisitIssueKey: 'HR-7' };
    const d = await svc.respond('100', { action: 'reaffirm', note: 'ok', by: OWNER } as never);
    expect(fake.comments).toEqual([]);
    expect(fake.issues.get('HR-7')!.resolution).toBeNull();
    expect(d.revisitIssueKey).toBeUndefined();
    expect(rev.m.size).toBe(0);
  });

  test('a Revisit item created before the record existed is adopted by its exact title', async () => {
    const { fake, engine, svc, rev } = await setup();
    fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    await engine.checkDecision('100');
    const key = (await svc.load('100'))!.revisitIssueKey!;
    rev.m.clear(); // simulate data from before the record existed
    await engine.checkDecision('100');
    expect(fake.created).toHaveLength(1); // no duplicate
    expect(rev.m.get('100')).toBe(key);
  });

  test('a stale pending claim no longer blocks Revisit items', async () => {
    const { fake, engine, svc, tick } = await setup();
    const prop = [...fake.pages.get('100')!.props.values()][0]!;
    prop.value = { ...(prop.value as object), revisitIssueKey: `pending:dead:${new Date('2026-12-06T09:00:00Z').getTime()}` };
    expect(claimIsStale('pending:x', new Date())).toBe(true);
    expect(claimIsStale(`pending:x:${Date.now()}`, new Date())).toBe(false);
    fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    tick('2026-12-06T10:05:00Z');
    await engine.checkDecision('100');
    expect(fake.created).toHaveLength(1);
    expect((await svc.load('100'))!.revisitIssueKey).toBe('MSD-901');
  });

  test('a fresh pending claim still blocks (another run is creating it)', async () => {
    const { fake, engine } = await setup();
    const prop = [...fake.pages.get('100')!.props.values()][0]!;
    prop.value = { ...(prop.value as object), revisitIssueKey: `pending:live:${new Date('2026-12-06T09:58:00Z').getTime()}` };
    fake.issues.get('MSD-12')!.duedate = '2027-02-14';
    await engine.checkDecision('100');
    expect(fake.created).toHaveLength(0);
  });

  test('a label failure after saving does not fail the save (no duplicate assumptions on retry)', async () => {
    const { fake, svc } = await setup();
    fake.failNext = { match: /\/label/, status: 500 };
    fake.issues.get('MSD-12')!.duedate = '2027-03-01';
    const d = await svc.addTripwire('100', 'Second', { ...dateSpec }, OWNER);
    expect(d.tripwires).toHaveLength(2);
  });

  test('the baseline is read with the observer client (the editor), not the app', async () => {
    const { svc } = await setup();
    const userView = new FakeAtlassian();
    userView.counts.set('project = HR', 0);
    const appView = svc as unknown as { deps: { app: FakeAtlassian } };
    appView.deps.app.counts.set('project = HR', 42);
    const d = await svc.addTripwire('100', 'HR quiet', { kind: 'jql_count', params: { jql: 'project = HR', operator: 'gt', threshold: 5 } }, OWNER, userView);
    expect(d.tripwires[1]!.baseline!.value).toBe(0);
  });

  test('the hourly run skips non-Tripwire pages without counting an error', async () => {
    const { fake, engine } = await setup();
    fake.addPage('9');
    fake.pages.get('9')!.labels.add('tripwire-decision');
    fake.pages.get('9')!.props.set('tripwire_decision', { id: 'p9', value: { title: 'old poc' }, version: 1 });
    fake.pages.get('100')!.labels.add('tripwire-decision');
    const s = await engine.runAll({});
    expect(s).toMatchObject({ checked: 1, errors: 0 });
  });

  test('installProduct reads the app context, then the event', () => {
    appContext.installation.contexts = ['ari:cloud:confluence::site/abc'];
    expect(installProduct({})).toBe('confluence');
    appContext.installation.contexts = ['ari:cloud:jira::site/abc'];
    expect(installProduct({})).toBe('jira');
    appContext.installation.contexts = [];
    expect(installProduct({ context: { installContext: 'ari:cloud:confluence::site/x' } })).toBe('confluence');
    expect(installProduct({})).toBe('unknown');
  });
});

describe('Demo loader resilience', () => {
  function demoSetup() {
    const fake = new FakeAtlassian();
    fake.counts.set('project = TRIPDEMO AND labels = blocker AND statusCategory != Done', 3);
    let state: DemoState | null = null;
    let n = 0;
    const demo = new DemoService({
      app: fake, user: fake, now: () => new Date('2026-12-06T10:00:00Z'), newId: () => `id${++n}`,
      store: { get: async () => state, set: async (s) => void (state = s) }, accountId: OWNER, macro: { appId: 'a', envId: 'e', envType: 'DEVELOPMENT' },
    });
    return { fake, demo, state: () => state };
  }

  test('a failure after a page is created does not duplicate it on retry, and remove finds it', async () => {
    const { fake, demo, state } = demoSetup();
    await demo.run('project');
    await demo.run('issues');
    fake.failNext = { match: /\/properties$/, status: 400 }; // decision create fails after the first page exists
    await expect(demo.run('pages', { spaceId: '1' })).rejects.toThrow();
    const firstPage = state()!.pages.atlas;
    expect(firstPage).toBeDefined();
    await demo.run('pages', { spaceId: '1' });
    expect(state()!.pages.atlas).toBe(firstPage);
    expect(fake.pages.size).toBe(3);
    await demo.run('check');
    expect((await demo.remove()).pages).toBe(3);
  });

  test('adopts its own TRIPDEMO project left by a timed-out run, refuses anyone else\'s', async () => {
    const { fake, demo } = demoSetup();
    fake.projects.add('TRIPDEMO');
    fake.projectNames.set('TRIPDEMO', DEMO_PROJECT_NAME);
    const own = await demo.run('project');
    expect(own).toMatchObject({ projectCreated: true, projectKey: 'TRIPDEMO' });
    const other = demoSetup();
    other.fake.projects.add('TRIPDEMO');
    other.fake.projectNames.set('TRIPDEMO', 'Payroll');
    // Someone else's project is left alone; the demo uses the next free key.
    expect((await other.demo.run('project')).projectKey).toBe('TRIPDEMO2');
    expect(other.fake.projectNames.get('TRIPDEMO')).toBe('Payroll');
  });

  test('all steps still produce the full scenario', async () => {
    const { demo, state } = demoSetup();
    for (const s of STEPS) await demo.run(s, { spaceId: '1' });
    expect(Object.keys(state()!.pages)).toHaveLength(3);
  });
});
