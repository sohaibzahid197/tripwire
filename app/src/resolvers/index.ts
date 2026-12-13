import Resolver from '@forge/resolver';
import api, { getAppContext } from '@forge/api';
import { kvs } from '@forge/kvs';
import { randomUUID } from 'node:crypto';
import { DecisionService } from '../services/decisions';
import { EngineService } from '../services/engine';
import { AppError, type ProductClient } from '../adapters/http';
import { canEditPage, canViewPage, getDecision } from '../adapters/confluence';
import { getIssueFacts, getIssueLinks } from '../adapters/jira';
import type { Decision, TripwireSpec } from '../domain/types';
import type { ResponseInput } from '../domain/health';
import { ISSUE_KEY } from '../domain/validate';
import { listRegister } from '../services/register';
import { revisitStore, targetStore } from '../storage';
import { canCreateIn } from '../adapters/jira';
import { DemoService, STEPS, type DemoState, type Step } from '../services/demo';

export type Result<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

type Ctx = { accountId?: string; extension?: { content?: { id?: string }; issue?: { key?: string } } };

const asApp = (): ProductClient => api.asApp() as unknown as ProductClient;
const asUser = (): ProductClient => api.asUser() as unknown as ProductClient;
const deps = () => ({ app: asApp(), now: () => new Date(), newId: () => randomUUID().slice(0, 8), revisits: revisitStore, targets: targetStore });
const service = () => new DecisionService(deps());

function pageIdOf(ctx: Ctx): string {
  const id = ctx.extension?.content?.id;
  if (!id || !/^\d+$/.test(String(id))) throw new AppError('validation', 'Tripwire must be placed on a Confluence page');
  return String(id);
}
function accountOf(ctx: Ctx): string {
  if (!ctx.accountId) throw new AppError('no_access', 'You need to be logged in');
  return ctx.accountId;
}

async function requireView(ctx: Ctx, pageId: string) {
  if (!(await canViewPage(asUser(), pageId))) throw new AppError('no_access', "You can't view this page");
}
async function requireEdit(ctx: Ctx, pageId: string) {
  if (!(await canEditPage(asApp(), pageId, accountOf(ctx)))) throw new AppError('no_access', 'Only people who can edit this page can change its decision');
}

/** Wrap a handler so every error becomes a safe, typed result for the UI. */
function safe<P, T>(fn: (payload: P, ctx: Ctx) => Promise<T>) {
  return async ({ payload, context }: { payload: P; context: Ctx }): Promise<Result<T>> => {
    try {
      return { ok: true, data: await fn(payload ?? ({} as P), context) };
    } catch (e) {
      if (e instanceof AppError) return { ok: false, error: { code: e.code, message: e.userMessage } };
      console.error('tripwire: unexpected error', (e as Error)?.name, (e as Error)?.message);
      return { ok: false, error: { code: 'internal', message: 'Something went wrong. Please try again.' } };
    }
  };
}

type Fields = { title: string; ownerId: string; decidedOn: string };

const resolver = new Resolver();

resolver.define(
  'decision.get',
  safe(async (_p: unknown, ctx): Promise<{ decision: Decision | null; canEdit: boolean; me: string }> => {
    const pageId = pageIdOf(ctx);
    await requireView(ctx, pageId);
    const [decision, canEdit] = await Promise.all([service().load(pageId), canEditPage(asApp(), pageId, accountOf(ctx))]);
    return { decision, canEdit, me: accountOf(ctx) };
  }) as never,
);

resolver.define(
  'decision.create',
  safe(async (p: Fields, ctx) => {
    const pageId = pageIdOf(ctx);
    await requireEdit(ctx, pageId);
    return service().create(pageId, p, accountOf(ctx));
  }) as never,
);

resolver.define(
  'decision.update',
  safe(async (p: Fields, ctx) => {
    const pageId = pageIdOf(ctx);
    await requireEdit(ctx, pageId);
    return service().updateFields(pageId, p, accountOf(ctx));
  }) as never,
);

resolver.define(
  'tripwire.preview',
  safe(async (p: { spec: TripwireSpec }, ctx) => {
    pageIdOf(ctx);
    // Preview as the user so people only see data they can see in Jira.
    return service().preview(p.spec, asUser());
  }) as never,
);

resolver.define(
  'tripwire.add',
  safe(async (p: { statement: string; spec: TripwireSpec }, ctx) => {
    const pageId = pageIdOf(ctx);
    await requireEdit(ctx, pageId);
    // The editor must be able to see the issue they reference.
    if ((p.spec.kind === 'issue_date' || p.spec.kind === 'issue_status') && ISSUE_KEY.test(p.spec.params.issueKey)) {
      const key = p.spec.params.issueKey;
      if (!(await getIssueFacts(asUser(), key))) throw new AppError('no_access', `You can't see ${key} in Jira`);
      // Tripwire opens the Revisit item in this issue's project, so the editor must be allowed to create there.
      const project = key.split('-')[0]!;
      if (!(await canCreateIn(asUser(), project))) throw new AppError('no_access', `You need permission to create work items in ${project}: Tripwire opens a Revisit item there if this breaks`);
    }
    if (p.spec.kind === 'page_changed' && !(await canViewPage(asUser(), String(p.spec.params.pageId)))) {
      throw new AppError('no_access', "You can't view that page");
    }
    // The baseline is read as the editor, so it can't reveal data they can't see.
    return service().addTripwire(pageId, p.statement, p.spec, accountOf(ctx), asUser());
  }) as never,
);

resolver.define(
  'tripwire.remove',
  safe(async (p: { tripwireId: string }, ctx) => {
    const pageId = pageIdOf(ctx);
    await requireEdit(ctx, pageId);
    return service().removeTripwire(pageId, String(p.tripwireId), accountOf(ctx));
  }) as never,
);

resolver.define(
  'decision.respond',
  safe(async (p: ResponseInput, ctx) => {
    const pageId = pageIdOf(ctx);
    await requireEdit(ctx, pageId);
    const d = await service().respond(pageId, { ...p, by: accountOf(ctx) } as ResponseInput);
    // Refresh the "Now" labels right away so the card shows the new limits.
    if (d.health === 'superseded') return d;
    await new EngineService(deps()).checkDecision(pageId);
    return service().load(pageId);
  }) as never,
);

resolver.define(
  'issue.lookup',
  safe(async (p: { key: string }) => {
    const key = String(p.key ?? '').trim().toUpperCase();
    if (!ISSUE_KEY.test(key)) throw new AppError('validation', 'Enter a Jira issue key like ABC-123');
    const facts = await getIssueFacts(asUser(), key);
    if (!facts) throw new AppError('not_found', `${key} not found, or you can't see it`);
    return facts;
  }) as never,
);

resolver.define(
  'decision.check',
  safe(async (_p: unknown, ctx) => {
    const pageId = pageIdOf(ctx);
    // The check runs as the app and writes to the page and Jira: editors only.
    await requireEdit(ctx, pageId);
    const engine = new EngineService(deps());
    await engine.checkDecision(pageId);
    return service().load(pageId);
  }) as never,
);

export type IssueDependent = { pageId: string; title: string; health: Decision['health']; assumptions: Array<{ statement: string; state: string; label?: string }> };

resolver.define(
  'issue.decisions',
  safe(async (_p: unknown, ctx): Promise<{ key: string; decisions: IssueDependent[]; restricted: number }> => {
    const key = String(ctx.extension?.issue?.key ?? '');
    if (!ISSUE_KEY.test(key)) throw new AppError('validation', 'Open this panel from a Jira issue');
    // Reading the property as the user proves they can see the issue.
    const links = await getIssueLinks(asUser(), key);
    const decisions: IssueDependent[] = [];
    let restricted = 0;
    for (const l of links.decisions.filter((x) => x.pageId)) {
      if (!(await canViewPage(asUser(), l.pageId))) {
        restricted++;
        continue;
      }
      const stored = await getDecision(asApp(), l.pageId);
      if (!stored) continue;
      const d = stored.decision;
      decisions.push({
        pageId: d.pageId,
        title: d.title,
        health: d.health,
        assumptions: d.tripwires
          .filter((t) => (t.kind === 'issue_date' || t.kind === 'issue_status') && t.params.issueKey === key)
          .map((t) => ({ statement: t.statement, state: t.state, label: t.message ?? t.last?.label })),
      });
    }
    const order = { at_risk: 0, needs_review: 1, healthy: 2, superseded: 3 } as const;
    decisions.sort((a, b) => order[a.health] - order[b.health]);
    return { key, decisions, restricted };
  }) as never,
);

resolver.define(
  'register.list',
  safe(async (_p: unknown, ctx) => ({ ...(await listRegister(asUser(), asApp())), me: accountOf(ctx) })) as never,
);

const demoStore = {
  get: async () => ((await kvs.get('demo')) as DemoState | undefined) ?? null,
  set: async (s: DemoState | null) => (s ? kvs.set('demo', s) : kvs.delete('demo')),
};
function demo(ctx: Ctx) {
  const c = getAppContext();
  return new DemoService({
    revisits: revisitStore, targets: targetStore,
    app: asApp(),
    user: asUser(),
    now: () => new Date(),
    newId: () => randomUUID(),
    store: demoStore,
    accountId: accountOf(ctx),
    macro: { appId: c.appAri.appId, envId: c.environmentAri.environmentId, envType: c.environmentType },
  });
}

resolver.define(
  'demo.status',
  safe(async (_p: unknown, ctx) => {
    const svc = demo(ctx);
    const isAdmin = await svc.isAdmin();
    return { isAdmin, state: await svc.state(), spaces: isAdmin ? await svc.spaces() : [] };
  }) as never,
);

resolver.define(
  'demo.run',
  safe(async (p: { step: Step; spaceId?: string }, ctx) => {
    if (!STEPS.includes(p.step)) throw new AppError('validation', 'Unknown step');
    return demo(ctx).run(p.step, { spaceId: p.spaceId ? String(p.spaceId) : undefined });
  }) as never,
);

resolver.define(
  'demo.remove',
  safe(async (_p: unknown, ctx) => demo(ctx).remove()) as never,
);

export const handler = resolver.getDefinitions();
