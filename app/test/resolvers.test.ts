import { FakeAtlassian } from './fakeAtlassian';

// One fake site serves both asApp() and asUser(); tests switch permissions on it.
const fake = new FakeAtlassian();
const defs: Record<string, (req: { payload: unknown; context: unknown }) => Promise<{ ok: boolean; data?: unknown; error?: { code: string; message: string } }>> = {};
const kv = new Map<string, unknown>();

jest.mock('@forge/api', () => ({
  __esModule: true,
  default: { asApp: () => fake, asUser: () => fake },
  getAppContext: () => ({ appAri: { appId: 'app' }, environmentAri: { environmentId: 'env' }, environmentType: 'DEVELOPMENT' }),
  route: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, s, i) => acc + s + (i < values.length ? encodeURIComponent(String(values[i])) : ''), ''),
}));
jest.mock('@forge/kvs', () => ({
  kvs: {
    get: async (k: string) => kv.get(k),
    set: async (k: string, v: unknown) => void kv.set(k, v),
    delete: async (k: string) => void kv.delete(k),
  },
}));
jest.mock('@forge/resolver', () => ({
  __esModule: true,
  default: class {
    define(name: string, fn: (typeof defs)[string]) {
      defs[name] = fn;
    }
    getDefinitions() {
      return defs;
    }
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
require('../src/resolvers/index');

const OWNER = 'owner-1';
const ctx = (accountId: string | undefined = OWNER, pageId = '100') => ({ accountId, extension: { content: { id: pageId } } });
const call = (name: string, payload: unknown, context: unknown = ctx()) => defs[name]!({ payload, context });
const FIELDS = { title: 'Launch Atlas in Q2', ownerId: OWNER, decidedOn: '2026-09-12' };
const DATE = { kind: 'issue_date', params: { issueKey: 'MSD-12', field: 'duedate', limit: '2027-02-01' } };

beforeEach(() => {
  fake.pages.clear();
  fake.issues.clear();
  fake.hidden.clear();
  fake.notEditors.clear();
  fake.createIssues = true;
  fake.admin = true;
  kv.clear();
  fake.addPage('100');
  fake.addIssue({ key: 'MSD-12', duedate: '2027-01-28' });
});

describe('resolver permission checks', () => {
  test('not logged in: no access', async () => {
    expect(await call('decision.get', {}, { extension: { content: { id: '100' } } })).toMatchObject({ ok: false, error: { code: 'no_access' } });
  });

  test('the page id must come from a Confluence page', async () => {
    expect(await call('decision.get', {}, { accountId: OWNER, extension: { content: { id: 'abc' } } })).toMatchObject({ ok: false, error: { code: 'validation' } });
  });

  test("a page the user can't view is refused", async () => {
    fake.hidden.add('100');
    expect(await call('decision.get', {}, ctx())).toMatchObject({ ok: false, error: { code: 'no_access' } });
  });

  test('viewers can read but only editors can create, add, respond or check', async () => {
    expect(await call('decision.create', FIELDS)).toMatchObject({ ok: true });
    fake.notEditors.add('viewer-1');
    const v = ctx('viewer-1');
    expect(await call('decision.get', {}, v)).toMatchObject({ ok: true, data: { canEdit: false } });
    for (const [name, payload] of [
      ['decision.update', FIELDS],
      ['tripwire.add', { statement: 'x', spec: DATE }],
      ['tripwire.remove', { tripwireId: 'x' }],
      ['decision.respond', { action: 'reaffirm', note: 'x' }],
      ['decision.check', {}],
    ] as const) {
      expect(await call(name, payload, v)).toMatchObject({ ok: false, error: { code: 'no_access' } });
    }
  });

  test("an editor can't watch an issue they can't see, or one in a project they can't create in", async () => {
    await call('decision.create', FIELDS);
    expect(await call('tripwire.add', { statement: 'x', spec: { ...DATE, params: { ...DATE.params, issueKey: 'HR-1' } } })).toMatchObject({ ok: false, error: { code: 'no_access' } });
    fake.createIssues = false;
    expect(await call('tripwire.add', { statement: 'x', spec: DATE })).toMatchObject({ ok: false, error: { message: expect.stringMatching(/create work items in MSD/) } });
    fake.createIssues = true;
    expect(await call('tripwire.add', { statement: 'Payments ships by 1 Feb', spec: DATE })).toMatchObject({ ok: true });
    expect(kv.get('targets:100')).toEqual(['issue:MSD-12']);
  });

  test("an editor can't watch a page they can't view", async () => {
    await call('decision.create', FIELDS);
    const spec = { kind: 'page_changed', params: { pageId: '999', since: '2026-12-01' } };
    expect(await call('tripwire.add', { statement: 'x', spec })).toMatchObject({ ok: false, error: { code: 'no_access' } });
  });

  test('issue.lookup validates the key', async () => {
    expect(await call('issue.lookup', { key: 'not a key' })).toMatchObject({ ok: false, error: { code: 'validation' } });
    expect(await call('issue.lookup', { key: 'msd-12' })).toMatchObject({ ok: true });
  });

  test('demo actions are for admins only and only known steps run', async () => {
    fake.admin = false;
    expect(await call('demo.run', { step: 'project', spaceId: '1' })).toMatchObject({ ok: false, error: { code: 'no_access' } });
    fake.admin = true;
    expect(await call('demo.run', { step: 'drop-tables' })).toMatchObject({ ok: false, error: { code: 'validation' } });
  });
});
