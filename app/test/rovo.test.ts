jest.mock('@forge/api', () => ({
  route: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, s, i) => acc + s + (i < values.length ? encodeURIComponent(String(values[i])) : ''), ''),
}));

import { DemoService, STEPS, type DemoState } from '../src/services/demo';
import { decisionsForIssue, explainDecision, listDecisions, suggestTripwires } from '../src/rovo/actions';
import { FakeAtlassian } from './fakeAtlassian';

async function demoSite() {
  const fake = new FakeAtlassian();
  fake.counts.set('project = TRIPDEMO AND labels = blocker AND statusCategory != Done', 3);
  let state: DemoState | null = null;
  let n = 0;
  const demo = new DemoService({
    app: fake, user: fake, now: () => new Date('2026-12-06T10:00:00Z'), newId: () => `id${++n}`,
    store: { get: async () => state, set: async (s) => void (state = s) }, accountId: 'owner-account-1', macro: { appId: 'a', envId: 'e', envType: 'DEVELOPMENT' },
  });
  for (const s of STEPS) await demo.run(s, { spaceId: '1' });
  return { fake, c: { user: fake, app: fake }, s: state! };
}

describe('Rovo actions (US7)', () => {
  test('list-decisions: default lists at risk and needs review, with evidence and links', async () => {
    const { c, s } = await demoSite();
    const r = await listDecisions(c, {});
    expect(r.decisions.map((d) => d.title)).toEqual(['Launch Atlas in Q2', 'Defer SOC 2 audit to Q3']);
    const atlas = r.decisions[0]!;
    expect(atlas).toMatchObject({ health: 'At risk', owner: 'Dana Owner', revisitItem: { key: s.revisitKey, url: `https://x.atlassian.net/browse/${s.revisitKey}` } });
    expect(atlas.assumptions).toHaveLength(1); // only the one that no longer holds
    expect(atlas.assumptions[0]).toMatchObject({ state: 'no longer holds', issue: { key: s.issues.payments } });
    expect(atlas.assumptions[0]!.evidence).toMatch(/after the limit/);
    expect(r.countsByHealth).toEqual({ 'At risk': 1, 'Needs review': 1, Healthy: 1 });
  });

  test('AC7.2: nothing at risk -> empty list with an explicit note', async () => {
    const fake = new FakeAtlassian();
    const r = await listDecisions({ user: fake, app: fake }, { health: 'at risk' });
    expect(r.filter).toBe('at_risk');
    expect(r.decisions).toEqual([]);
    expect(r.note).toMatch(/No decisions match/);
  });

  test('AC7.1: decisions on pages the user cannot view are left out', async () => {
    const { c, fake, s } = await demoSite();
    fake.hidden.add(s.pages.atlas!);
    const r = await listDecisions(c, { health: 'all' });
    expect(r.decisions.map((d) => d.title)).not.toContain('Launch Atlas in Q2');
    expect((await explainDecision(c, { pageId: s.pages.atlas })).found).toBe(false);
    const forIssue = await decisionsForIssue(c, { issueKey: s.issues.payments });
    expect(forIssue).toMatchObject({ found: true, decisions: [], restrictedDecisions: 1 });
  });

  test('explain-decision by title, by current page, ambiguous and missing', async () => {
    const { c, s } = await demoSite();
    const byTitle = await explainDecision(c, { title: 'launch atlas' });
    expect(byTitle.found).toBe(true);
    expect((byTitle as { decision: { assumptions: unknown[]; recentActivity: unknown[] } }).decision.assumptions).toHaveLength(3);
    expect((await explainDecision(c, { contextPageId: s.pages.soc2 })) as { decision: { health: string } }).toMatchObject({ decision: { health: 'Needs review' } });
    expect(await explainDecision(c, { title: 'e' })).toMatchObject({ found: false, message: expect.stringMatching(/More than one/) });
    expect(await explainDecision(c, { title: 'no such decision' })).toMatchObject({ found: false });
    // A title that matches nothing must not fall back to the page the user is on.
    expect(await explainDecision(c, { title: 'Move HQ to Mars', contextPageId: s.pages.atlas })).toMatchObject({ found: false });
  });

  test('decisions-for-issue: only the assumptions about that issue; bad keys handled', async () => {
    const { c, s } = await demoSite();
    const r = await decisionsForIssue(c, { issueKey: s.issues.payments!.toLowerCase() });
    expect(r).toMatchObject({ found: true, restrictedDecisions: 0 });
    const d = (r as { decisions: Array<{ title: string; assumptions: unknown[] }> }).decisions;
    expect(d).toHaveLength(1);
    expect(d[0]!.assumptions).toHaveLength(1);
    expect(await decisionsForIssue(c, { issueKey: 'nope' })).toMatchObject({ found: false });
    expect(await decisionsForIssue(c, { issueKey: 'ZZZ-1' })).toMatchObject({ found: false });
  });

  test('suggest-tripwires: issues mentioned on the page, marks ones already watched', async () => {
    const { c, fake, s } = await demoSite();
    fake.bodies.set(s.pages.atlas!, `<p>Depends on ${s.issues.payments} and ${s.issues.t1} and FAKE-999.</p>`);
    const r = (await suggestTripwires(c, { contextPageId: s.pages.atlas })) as { candidates: Array<{ issueKey: string; alreadyWatched: boolean; suggestion: string }> };
    expect(r.candidates.map((x) => [x.issueKey, x.alreadyWatched])).toEqual([[s.issues.payments, true], [s.issues.t1, false]]);
    expect(r.candidates[1]!.suggestion).toMatch(/status tripwire/);
    expect(await suggestTripwires(c, {})).toMatchObject({ found: false });
  });
});

test('when() formats times for quoting', () => {
  const { when } = jest.requireActual('../src/rovo/actions');
  expect(when('2026-12-05T23:14:48.134Z')).toBe('5 Dec 2026, 23:14 UTC');
  expect(when(undefined)).toBeNull();
});
