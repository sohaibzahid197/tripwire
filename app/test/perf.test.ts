jest.mock('@forge/api', () => ({
  route: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, s, i) => acc + s + (i < values.length ? encodeURIComponent(String(values[i])) : ''), ''),
}));

import { DecisionService } from '../src/services/decisions';
import { EngineService } from '../src/services/engine';
import { FakeAtlassian } from './fakeAtlassian';
import type { TripwireSpec } from '../src/domain/types';

/**
 * Performance model: 50 decisions x 10 tripwires = 500 tripwires. We count API calls per
 * full run; at a measured ~150 ms per Atlassian call that gives the wall time.
 */
test('500 tripwires: one full run stays well inside 900 s', async () => {
  const fake = new FakeAtlassian();
  const deps = { app: fake, now: () => new Date('2026-12-06T10:00:00Z'), newId: (() => { let n = 0; return () => `t${++n}`; })() };
  const svc = new DecisionService(deps);
  for (let d = 0; d < 50; d++) {
    const pageId = String(1000 + d);
    fake.addPage(pageId);
    await svc.create(pageId, { title: `Decision ${d}`, ownerId: 'owner-account-1', decidedOn: '2026-11-01' }, 'owner-account-1');
    for (let t = 0; t < 10; t++) {
      const key = `PERF-${d * 10 + t + 1}`;
      fake.addIssue({ key, duedate: '2027-01-01' });
      const jql = `project = PERF AND labels = l${t % 3}`;
      fake.counts.set(jql, 2);
      const spec: TripwireSpec =
        t % 4 === 0 ? { kind: 'jql_count', params: { jql, operator: 'gt', threshold: 5 } }
        : t % 4 === 1 ? { kind: 'review_date', params: { date: '2027-06-01' } }
        : { kind: 'issue_date', params: { issueKey: key, field: 'duedate', limit: '2027-02-01' } };
      await svc.addTripwire(pageId, `Assumption ${t}`, spec, 'owner-account-1');
    }
  }
  fake.calls = [];
  const engine = new EngineService(deps);
  const sum = await engine.runAll({ budgetMs: 600_000 });
  expect(sum).toMatchObject({ checked: 50, errors: 0, next: null });
  const calls = fake.calls.length;
  const perDecision = calls / 50;
  const seconds = (calls * 0.15).toFixed(0);
  console.log(`perf: ${calls} API calls for 500 tripwires (${perDecision.toFixed(1)} per decision) ≈ ${seconds} s at 150 ms/call`);
  expect(calls * 0.15).toBeLessThan(900);
});
