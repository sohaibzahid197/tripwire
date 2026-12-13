jest.mock('@forge/api', () => ({
  route: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, s, i) => acc + s + (i < values.length ? encodeURIComponent(String(values[i])) : ''), ''),
}));

import { DecisionService } from '../src/services/decisions';
import { DEMO_LABEL, DemoService, STEPS, pageAdf, type DemoState } from '../src/services/demo';
import { listRegister, sortRows, type RegisterRow } from '../src/services/register';
import { FakeAtlassian } from './fakeAtlassian';

const ME = 'admin-1';
const BLOCKERS = 'project = TRIPDEMO AND labels = blocker AND statusCategory != Done';

function setup() {
  const fake = new FakeAtlassian();
  fake.counts.set(BLOCKERS, 3);
  let state: DemoState | null = null;
  const store = { get: async () => state, set: async (s: DemoState | null) => void (state = s) };
  let n = 0;
  const deps = { app: fake, user: fake, now: () => new Date('2026-12-06T10:00:00Z'), newId: () => `id${++n}`, store, accountId: ME, macro: { appId: 'app', envId: 'env', envType: 'DEVELOPMENT' } };
  return { fake, demo: new DemoService(deps), svc: new DecisionService(deps), state: () => state };
}

async function loadAll(demo: DemoService) {
  for (const s of STEPS) await demo.run(s, { spaceId: '753665' });
}

describe('DemoService (US8)', () => {
  test('creates project, 12 issues, 3 decisions: one at risk with a Revisit item, one healthy, one needs review', async () => {
    const { fake, demo, svc, state } = setup();
    await loadAll(demo);
    const s = state()!;
    expect(fake.projects.has('TRIPDEMO')).toBe(true);
    expect(Object.keys(s.issues)).toHaveLength(12);
    expect(Object.keys(s.pages)).toHaveLength(3);
    const atlas = (await svc.load(s.pages.atlas!))!;
    expect(atlas.tripwires).toHaveLength(3);
    expect(atlas.tripwires.filter((t) => t.state === 'tripped')).toHaveLength(1);
    expect(atlas.health).toBe('at_risk');
    expect(s.revisitKey).toBe(atlas.revisitIssueKey);
    expect((await svc.load(s.pages.vendor!))!.health).toBe('healthy');
    expect((await svc.load(s.pages.soc2!))!.health).toBe('needs_review');
    // Exactly one Revisit item on top of the 12 demo issues.
    expect(fake.created.filter((c) => String(c.fields.summary).startsWith('Revisit'))).toHaveLength(1);
    expect(fake.pages.get(s.pages.atlas!)!.labels.has(DEMO_LABEL)).toBe(true);
  });

  test('steps are idempotent: running again creates nothing new', async () => {
    const { fake, demo } = setup();
    await loadAll(demo);
    const before = fake.created.length;
    await loadAll(demo);
    expect(fake.created.length).toBe(before);
  });

  test('resumes after a failure part-way through the issues', async () => {
    const { fake, demo, state } = setup();
    await demo.run('project');
    fake.failNext = { match: /^\/rest\/api\/3\/issue$/, status: 400 };
    // first issue has a due date, so a 400 retries without it; make the retry fail too
    fake.rejectAssignee = false;
    await demo.run('issues').catch(() => undefined);
    await demo.run('issues');
    expect(Object.keys(state()!.issues)).toHaveLength(12);
  });

  test('sets the due date afterwards when the create screen rejects it', async () => {
    const { fake, demo, state } = setup();
    fake.rejectDueOnCreate = true;
    await demo.run('project');
    await demo.run('issues');
    expect(fake.issues.get(state()!.issues.payments!)!.duedate).toBe('2027-02-14');
  });

  test('refuses non-admins', async () => {
    const { fake, demo } = setup();
    fake.admin = false;
    await expect(demo.run('project')).rejects.toThrow(/administrators/);
    await expect(demo.remove()).rejects.toThrow(/administrators/);
  });

  test('never reuses another TRIPDEMO project: falls back to TRIPDEMO2', async () => {
    const { fake, demo, state } = setup();
    fake.projects.add('TRIPDEMO');
    await demo.run('project');
    expect(state()!.projectKey).toBe('TRIPDEMO2');
  });

  test('remove then load again: the trashed TRIPDEMO key is skipped (B16) and the whole demo works on TRIPDEMO2', async () => {
    const { fake, demo, svc, state } = setup();
    await loadAll(demo);
    await demo.remove();
    fake.counts.set(BLOCKERS.replace('TRIPDEMO', 'TRIPDEMO2'), 3);
    await loadAll(demo);
    const s = state()!;
    expect(s.projectKey).toBe('TRIPDEMO2');
    expect(Object.values(s.issues).every((k) => k.startsWith('TRIPDEMO2-'))).toBe(true);
    expect((await svc.load(s.pages.atlas!))!.health).toBe('at_risk');
  });

  test('gives up with a clear message when every demo key is taken', async () => {
    const { fake, demo } = setup();
    for (const k of ['TRIPDEMO', ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => `TRIPDEMO${n}`)]) fake.trashedProjects.add(k);
    await expect(demo.run('project')).rejects.toThrow(/Jira didn't create the demo project: .*uses this project key/);
  });

  test('state() reports the current Revisit key, not the one saved at load time (B18)', async () => {
    const { demo, svc, state } = setup();
    await loadAll(demo);
    const atlas = state()!.pages.atlas!;
    const d = (await svc.load(atlas))!;
    // Simulate a later trip that replaced the Revisit item.
    const fake = (demo as unknown as { d: { app: { pages: Map<string, { props: Map<string, { value: { revisitIssueKey?: string } }> }> } } }).d.app;
    fake.pages.get(atlas)!.props.get('tripwire_decision')!.value.revisitIssueKey = 'TRIPDEMO-99';
    expect(d.revisitIssueKey).not.toBe('TRIPDEMO-99');
    expect((await demo.state())!.revisitKey).toBe('TRIPDEMO-99');
  });

  test('spaces: lists any space type (a new site has only an onboarding space), personal last', async () => {
    const { demo } = setup();
    expect((await demo.spaces()).map((s) => s.key)).toEqual(['EO', '~me']);
  });

  test('pages step needs a space and the issues', async () => {
    const { demo } = setup();
    await expect(demo.run('pages')).rejects.toThrow(/space/);
    await expect(demo.run('pages', { spaceId: '1' })).rejects.toThrow(/issues first/);
  });

  test('remove trashes pages and project and forgets the state', async () => {
    const { fake, demo, state } = setup();
    await loadAll(demo);
    const r = await demo.remove();
    expect(r).toEqual({ pages: 3, project: true });
    expect(fake.projects.has('TRIPDEMO')).toBe(false);
    expect(state()).toBeNull();
  });

  test('review round 3: a page that fails to delete is kept so remove can be tried again', async () => {
    const { fake, demo, state } = setup();
    await loadAll(demo);
    fake.failNext = { match: /\/wiki\/api\/v2\/pages\/\w+$/, status: 403 };
    await expect(demo.remove()).rejects.toThrow(/Couldn't move 1 demo page/);
    expect(Object.keys(state()!.pages)).toHaveLength(1);
    await demo.remove();
    expect(state()).toBeNull();
  });

  test('pageAdf embeds the macro for this app and environment', () => {
    const adf = pageAdf('Body', { appId: 'a', envId: 'e', envType: 'DEVELOPMENT' }, 'L1');
    const ext = adf.content[2] as { attrs: { extensionKey: string; text: string; parameters: { extensionId: string; forgeEnvironment: string } } };
    expect(ext.attrs.extensionKey).toBe('a/e/static/tripwire-decision');
    expect(ext.attrs.parameters.extensionId).toBe('ari:cloud:ecosystem::extension/a/e/static/tripwire-decision');
    expect(ext.attrs.text).toBe('Tripwire decision (Development)');
    expect(pageAdf('x', { appId: 'a', envId: 'e', envType: 'PRODUCTION' }, 'L').content[2]!.attrs!.text).toBe('Tripwire decision');
  });
});

describe('Register (US6)', () => {
  test('lists decisions with counts, at risk first', async () => {
    const { demo, fake } = setup();
    await loadAll(demo);
    const { rows, truncated } = await listRegister(fake, fake);
    expect(truncated).toBe(false);
    expect(rows.map((r) => r.health)).toEqual(['at_risk', 'needs_review', 'healthy']);
    expect(rows[0]).toMatchObject({ title: 'Launch Atlas in Q2', tripped: 1, total: 3, ownerId: ME, spaceKey: 'EO' });
  });

  test('empty site gives no rows', async () => {
    const fake = new FakeAtlassian();
    expect((await listRegister(fake, fake)).rows).toEqual([]);
  });

  test('sortRows: health order, then oldest check first', () => {
    const r = (pageId: string, health: RegisterRow['health'], lastCheckedAt?: string): RegisterRow => ({ pageId, title: pageId, health, ownerId: 'o', tripped: 0, total: 0, unknown: 0, lastCheckedAt });
    const sorted = sortRows([r('a', 'healthy', '2026-12-02'), r('b', 'superseded'), r('c', 'at_risk'), r('d', 'healthy', '2026-12-01'), r('e', 'needs_review')]);
    expect(sorted.map((x) => x.pageId)).toEqual(['c', 'e', 'd', 'a', 'b']);
  });
});

test('register skips pages with an old or broken decision property', async () => {
  const fake = new FakeAtlassian();
  fake.addPage('9');
  fake.pages.get('9')!.labels.add('tripwire-decision');
  fake.pages.get('9')!.props.set('tripwire_decision', { id: 'p', value: { title: 'old poc' }, version: 1 });
  expect((await listRegister(fake, fake)).rows).toEqual([]);
});
