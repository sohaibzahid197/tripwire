jest.mock('@forge/api', () => ({
  route: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, s, i) => acc + s + (i < values.length ? encodeURIComponent(String(values[i])) : ''), ''),
}));

import { evaluate } from '../src/domain/evaluate';
import { deriveHealth } from '../src/domain/health';
import { validateTripwire } from '../src/domain/validate';
import { DecisionService } from '../src/services/decisions';
import { EngineService } from '../src/services/engine';
import { pageIdFrom } from '../src/frontend/pageId';
import type { Tripwire, TripwireSpec } from '../src/domain/types';
import { FakeAtlassian } from './fakeAtlassian';

const spec: TripwireSpec = { kind: 'page_changed', params: { pageId: '200', since: '2026-12-01' } };
const page = (editedAt: string) => ({ kind: 'page' as const, found: true as const, version: 4, editedAt, title: 'Pricing policy' });

describe('page_changed tripwire (FR14)', () => {
  test('holds when the last edit is before the since date', () => {
    const r = evaluate(spec, page('2026-11-30T18:00:00Z'), '2026-12-06');
    expect(r.state).toBe('ok');
    expect(r.label).toBe('"Pricing policy" last edited 30 Nov 2026 (version 4) · watching since 1 Dec 2026');
    expect(evaluate(spec, page('2026-12-01T08:00:00Z'), '2026-12-06').state).toBe('tripped'); // same day counts
  });
  test('trips when the page is edited after the since date', () => {
    const r = evaluate(spec, page('2026-12-03T08:00:00Z'), '2026-12-06');
    expect(r).toMatchObject({ state: 'tripped', value: 4, message: '"Pricing policy" was edited on 3 Dec 2026 (watching from 1 Dec 2026)' });
  });
  test("can't check a missing page", () => {
    expect(evaluate(spec, { kind: 'page', found: false, reason: 'not_found' }, '2026-12-06')).toMatchObject({ state: 'unknown', message: expect.stringMatching(/not found/) });
    expect(evaluate(spec, { kind: 'page', found: false, reason: 'error' }, '2026-12-06').state).toBe('unknown');
  });
  test('validation', () => {
    expect(validateTripwire('x', spec, 0).ok).toBe(true);
    const bad = validateTripwire('x', { kind: 'page_changed', params: { pageId: 'abc', since: 'soon' } }, 0);
    expect(bad).toEqual({ ok: false, errors: { pageId: expect.any(String), since: expect.any(String) } });
  });
  test('a tripped page edit means Needs review, not At risk', () => {
    const t = { ...spec, id: 'a', statement: 's', state: 'tripped' } as Tripwire;
    expect(deriveHealth({ health: 'healthy', tripwires: [t] })).toBe('needs_review');
    const hard = { kind: 'review_date', params: { date: '2026-01-01' }, id: 'b', statement: 's', state: 'ok' } as Tripwire;
    expect(deriveHealth({ health: 'healthy', tripwires: [t, hard] })).toBe('needs_review');
  });
  test('pageIdFrom accepts links and ids', () => {
    expect(pageIdFrom('https://x.atlassian.net/wiki/spaces/EO/pages/3211272/Decision+Launch')).toBe('3211272');
    expect(pageIdFrom('https://x.atlassian.net/wiki/pages/viewpage.action?pageId=42')).toBe('42');
    expect(pageIdFrom(' 99 ')).toBe('99');
  });
  test('end to end: edit after the date -> needs review, no Revisit item, history says review due', async () => {
    const fake = new FakeAtlassian();
    fake.addPage('100');
    fake.addPage('200', 'Pricing policy');
    fake.edits.set('200', { number: 3, createdAt: '2026-11-20T10:00:00Z' });
    const deps = { app: fake, now: () => new Date('2026-12-06T10:00:00Z'), newId: () => 'n1' };
    const svc = new DecisionService(deps);
    await svc.create('100', { title: 'Keep prices', ownerId: 'owner-account-1', decidedOn: '2026-11-25' }, 'owner-account-1');
    await svc.addTripwire('100', 'Pricing policy stays as agreed', { kind: 'page_changed', params: { pageId: '200', since: '2026-11-21' } }, 'owner-account-1');
    const engine = new EngineService(deps);
    expect((await engine.checkDecision('100'))!.health).toBe('healthy');
    fake.edits.set('200', { number: 4, createdAt: '2026-12-05T10:00:00Z' });
    const r = await engine.checkDecision('100');
    expect(r!.health).toBe('needs_review');
    expect(fake.created).toHaveLength(0);
    const d = (await svc.load('100'))!;
    expect(d.history[0]).toMatchObject({ type: 'review_due', detail: expect.stringMatching(/was edited on 5 Dec 2026/) });
  });
});
