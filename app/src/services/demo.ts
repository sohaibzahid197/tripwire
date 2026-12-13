import { route } from "@forge/api";
import {
  AppError,
  JSON_HEADERS,
  toAppError,
  withRetry,
  type ProductClient,
} from "../adapters/http";
import { pickIssueType } from "../adapters/jira";
import type { TripwireSpec } from "../domain/types";
import { DecisionService, type Deps } from "./decisions";
import { EngineService } from "./engine";

/** Everything the loader created, so it can resume and later remove it. */
export type DemoState = {
  projectKey: string;
  projectCreated: boolean;
  issues: Record<string, string>; // demo issue id -> Jira key
  pages: Record<string, string>; // demo decision id -> Confluence page id
  spaceId?: string;
  checked: boolean;
  revisitKey?: string;
};

export type DemoStore = {
  get(): Promise<DemoState | null>;
  set(s: DemoState | null): Promise<void>;
};
export type MacroRef = { appId: string; envId: string; envType: string };
export type DemoDeps = Deps & {
  user: ProductClient;
  store: DemoStore;
  macro: MacroRef;
  accountId: string;
};

export const DEMO_PROJECT = "TRIPDEMO";
export const DEMO_KEYS = [DEMO_PROJECT, ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${DEMO_PROJECT}${n}`)];
const TEMPLATES = [
  { projectTypeKey: "software", projectTemplateKey: "com.pyxis.greenhopper.jira:gh-simplified-kanban-classic" },
  { projectTypeKey: "business", projectTemplateKey: "com.atlassian.jira-core-project-templates:jira-core-simplified-task-tracking" },
];

/** Reads a failed create-project answer once: is the key or name taken (trash included), and Jira's own words. */
async function createError(res: { status: number; text: () => Promise<string> }): Promise<{ taken: boolean; detail: string }> {
  let body: { errors?: Record<string, string>; errorMessages?: string[] } = {};
  try {
    body = JSON.parse(await res.text());
  } catch {
    /* not JSON */
  }
  const detail = [...(body.errorMessages ?? []), ...Object.values(body.errors ?? {})].join("; ");
  return { taken: res.status === 400 && !!(body.errors?.projectKey || body.errors?.projectName), detail };
}
export const DEMO_LABEL = "tripwire-demo";
export const DEMO_PROJECT_NAME = "Tripwire Demo (Northwind Labs)";
export const STEPS = ["project", "issues", "pages", "check"] as const;
export type Step = (typeof STEPS)[number];

const addDays = (now: Date, n: number) =>
  new Date(now.getTime() + n * 86400000).toISOString().slice(0, 10);

/** Fictional company "Northwind Labs". Due dates are relative to today so the demo always works. */
export function demoIssues(now: Date) {
  return [
    {
      id: "payments",
      summary: "Payments epic: card checkout for Atlas",
      due: addDays(now, 70),
    },
    {
      id: "onboarding",
      summary: "Atlas mobile onboarding flow",
      due: addDays(now, 40),
    },
    {
      id: "vendor",
      summary: "Sign support tooling contract with one vendor",
      due: addDays(now, 30),
    },
    {
      id: "soc2",
      summary: "SOC 2 readiness checklist",
      due: addDays(now, 120),
    },
    {
      id: "b1",
      summary: "Checkout fails on expired cards",
      labels: ["blocker"],
    },
    {
      id: "b2",
      summary: "Onboarding skips email verification",
      labels: ["blocker"],
    },
    {
      id: "b3",
      summary: "Support widget missing on Safari",
      labels: ["blocker"],
    },
    { id: "t1", summary: "Atlas pricing page copy" },
    { id: "t2", summary: "Migrate support macros to the new vendor" },
    { id: "t3", summary: "Collect access reviews for SOC 2" },
    { id: "t4", summary: "Atlas launch checklist" },
    { id: "t5", summary: "Train support team on the new tool" },
  ] as Array<{ id: string; summary: string; due?: string; labels?: string[] }>;
}

type DemoTripwire = {
  statement: string;
  spec: (keys: Record<string, string>, projectKey: string) => TripwireSpec;
};

export function demoDecisions(
  now: Date,
): Array<{
  id: string;
  title: string;
  decidedOn: string;
  body: string;
  tripwires: DemoTripwire[];
}> {
  return [
    {
      id: "atlas",
      title: "Launch Atlas in Q2",
      decidedOn: addDays(now, -30),
      body: "We will launch Atlas to all customers next quarter. This depends on payments shipping first and on keeping open blockers low.",
      tripwires: [
        {
          statement: "Payments epic ships at least two weeks before launch",
          spec: (k) => ({
            kind: "issue_date",
            params: {
              issueKey: k.payments!,
              field: "duedate",
              limit: addDays(now, 56),
            },
          }),
        },
        {
          statement: "Mobile onboarding is ready before launch",
          spec: (k) => ({
            kind: "issue_date",
            params: {
              issueKey: k.onboarding!,
              field: "duedate",
              limit: addDays(now, 60),
            },
          }),
        },
        {
          statement: "No more than 5 open launch blockers",
          spec: (_k, projectKey) => ({
            kind: "jql_count",
            params: {
              jql: `project = ${projectKey} AND labels = blocker AND statusCategory != Done`,
              operator: "gt",
              threshold: 5,
            },
          }),
        },
      ],
    },
    {
      id: "vendor",
      title: "Use one vendor for support tooling",
      decidedOn: addDays(now, -20),
      body: "We will move all support tooling to a single vendor to cut cost and training time.",
      tripwires: [
        {
          statement: "The vendor contract isn't abandoned",
          spec: (k) => ({
            kind: "issue_status",
            params: {
              issueKey: k.vendor!,
              badStatuses: ["Won't Do", "Cancelled"],
            },
          }),
        },
        {
          statement: "Revisit after one quarter",
          spec: () => ({
            kind: "review_date",
            params: { date: addDays(now, 90) },
          }),
        },
      ],
    },
    {
      id: "soc2",
      title: "Defer SOC 2 audit to Q3",
      decidedOn: addDays(now, -100),
      body: "We will defer the SOC 2 audit to Q3 and focus on the Atlas launch first.",
      tripwires: [
        {
          statement: "Re-check the audit timing with the security team",
          spec: () => ({
            kind: "review_date",
            params: { date: addDays(now, -3) },
          }),
        },
      ],
    },
  ];
}

/** ADF for a page with an intro paragraph and the Tripwire macro. */
export function pageAdf(text: string, m: MacroRef, localId: string) {
  const key = `${m.appId}/${m.envId}/static/tripwire-decision`;
  const suffix =
    m.envType === "PRODUCTION"
      ? ""
      : ` (${m.envType.charAt(0)}${m.envType.slice(1).toLowerCase()})`;
  return {
    type: "doc",
    version: 1,
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Demo data created by Tripwire (fictional company Northwind Labs).",
            marks: [{ type: "em" }],
          },
        ],
      },
      { type: "paragraph", content: [{ type: "text", text }] },
      {
        type: "extension",
        attrs: {
          layout: "default",
          extensionType: "com.atlassian.ecosystem",
          extensionKey: key,
          text: `Tripwire decision${suffix}`,
          parameters: {
            layout: "extension",
            forgeEnvironment: m.envType,
            localId,
            extensionId: `ari:cloud:ecosystem::extension/${key}`,
            render: "native",
            extensionTitle: `Tripwire decision${suffix}`,
          },
          localId,
        },
      },
    ],
  };
}

export class DemoService {
  constructor(private d: DemoDeps) {}

  /** True if the user is a Jira administrator (creating a project needs it). */
  async isAdmin(): Promise<boolean> {
    const res = await withRetry(() =>
      this.d.user.requestJira(
        route`/rest/api/3/mypermissions?permissions=ADMINISTER`,
        { headers: JSON_HEADERS },
      ),
    );
    if (!res.ok) return false;
    const body = (await res.json()) as {
      permissions?: { ADMINISTER?: { havePermission?: boolean } };
    };
    return body.permissions?.ADMINISTER?.havePermission === true;
  }

  async spaces(): Promise<Array<{ id: string; key: string; name: string }>> {
    const res = await withRetry(() =>
      this.d.user.requestConfluence(
        route`/wiki/api/v2/spaces?limit=50&status=current`,
        { headers: JSON_HEADERS },
      ),
    );
    if (!res.ok) throw await toAppError(res, "spaces");
    const body = (await res.json()) as {
      results?: Array<{ id: string; key: string; name: string; type?: string }>;
    };
    // Any space type works (new sites start with an "onboarding" space). Personal spaces go last.
    const all = body.results ?? [];
    const ordered = [...all.filter((s) => s.type !== "personal"), ...all.filter((s) => s.type === "personal")];
    return ordered.map((s) => ({
      id: String(s.id),
      key: s.key,
      name: s.name,
    }));
  }

  /** Run one loader step. Steps are idempotent so a failed run can be resumed. */
  async run(step: Step, opts: { spaceId?: string } = {}): Promise<DemoState> {
    if (!(await this.isAdmin()))
      throw new AppError(
        "no_access",
        "Only Jira administrators can load demo data",
      );
    let s = (await this.d.store.get()) ?? {
      projectKey: DEMO_PROJECT,
      projectCreated: false,
      issues: {},
      pages: {},
      checked: false,
    };
    if (step === "project") s = await this.project(s);
    if (step === "issues") s = await this.issues(s);
    if (step === "pages") s = await this.pages(s, opts.spaceId ?? s.spaceId);
    if (step === "check") s = await this.check(s);
    await this.d.store.set(s);
    return s;
  }

  private async project(s: DemoState): Promise<DemoState> {
    if (s.projectCreated) return s;
    // A removed demo project stays in the Jira trash for 60 days and keeps its key and name,
    // so try TRIPDEMO, then TRIPDEMO2 … TRIPDEMO9 (each with its own name).
    let failure: { status: number; detail: string } | null = null;
    for (const [i, key] of DEMO_KEYS.entries()) {
      const name = i === 0 ? DEMO_PROJECT_NAME : `${DEMO_PROJECT_NAME} ${i + 1}`;
      const existing = await withRetry(() =>
        this.d.user.requestJira(route`/rest/api/3/project/${key}`, { headers: JSON_HEADERS }),
      );
      if (existing.ok) {
        // Our own project from a run that timed out after creating it: adopt it. Anything else is not ours.
        if (((await existing.json()) as { name?: string }).name === name)
          return { ...s, projectKey: key, projectCreated: true };
        continue;
      }
      for (const t of TEMPLATES) {
        const res = await withRetry(() =>
          this.d.user.requestJira(route`/rest/api/3/project`, {
            method: "POST",
            headers: JSON_HEADERS,
            body: JSON.stringify({ key, name, leadAccountId: this.d.accountId, assigneeType: "UNASSIGNED", ...t }),
          }),
        );
        if (res.ok) return { ...s, projectKey: key, projectCreated: true };
        const e = await createError(res);
        failure = { status: res.status, detail: e.detail };
        if (e.taken) break; // try the next key
      }
      if (failure && failure.status !== 400) break; // permissions or outage: more keys won't help
    }
    if (!failure)
      throw new AppError("conflict", `Jira projects ${DEMO_KEYS[0]} to ${DEMO_KEYS[DEMO_KEYS.length - 1]} already exist. Remove one first.`, 409);
    if (failure.status === 401 || failure.status === 403)
      throw new AppError("no_access", "Only Jira administrators can create the demo project.", failure.status);
    throw new AppError("bad_request", `Jira didn't create the demo project${failure.detail ? `: ${failure.detail}` : ""}`.slice(0, 300), failure.status);
  }

  private async issues(s: DemoState): Promise<DemoState> {
    if (!s.projectCreated)
      throw new AppError("validation", "Create the demo project first");
    const typeId = await pickIssueType(this.d.app, s.projectKey);
    if (!typeId)
      throw new AppError(
        "upstream",
        "Couldn't find an issue type in the demo project",
      );
    const issues = { ...s.issues };
    for (const i of demoIssues(this.d.now())) {
      if (issues[i.id]) continue;
      const fields: Record<string, unknown> = {
        project: { key: s.projectKey },
        issuetype: { id: typeId },
        summary: i.summary,
        ...(i.labels ? { labels: i.labels } : {}),
      };
      let dueSet = !!i.due;
      let res = await withRetry(() =>
        this.d.app.requestJira(route`/rest/api/3/issue`, {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({
            fields: { ...fields, ...(i.due ? { duedate: i.due } : {}) },
          }),
        }),
      );
      // Some create screens hide the due date: create without it, then set it.
      if (res.status === 400 && i.due) {
        dueSet = false;
        res = await withRetry(() =>
          this.d.app.requestJira(route`/rest/api/3/issue`, {
            method: "POST",
            headers: JSON_HEADERS,
            body: JSON.stringify({ fields }),
          }),
        );
      }
      if (!res.ok) throw await toAppError(res, "a demo issue");
      const key = ((await res.json()) as { key: string }).key;
      issues[i.id] = key;
      if (i.due && !dueSet) await this.setDue(key, i.due);
      // Save progress after every issue so a timeout can resume.
      await this.d.store.set({ ...s, issues });
    }
    return { ...s, issues };
  }

  private async setDue(key: string, due: string) {
    const get = await withRetry(() =>
      this.d.app.requestJira(route`/rest/api/3/issue/${key}?fields=duedate`, {
        headers: JSON_HEADERS,
      }),
    );
    if (
      get.ok &&
      ((await get.json()) as { fields?: { duedate?: string } }).fields
        ?.duedate === due
    )
      return;
    const res = await withRetry(() =>
      this.d.app.requestJira(route`/rest/api/3/issue/${key}`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({ fields: { duedate: due } }),
      }),
    );
    if (!res.ok) throw await toAppError(res, `the due date on ${key}`);
  }

  private async pages(s: DemoState, spaceId?: string): Promise<DemoState> {
    if (!spaceId)
      throw new AppError(
        "validation",
        "Choose a Confluence space for the demo pages",
      );
    if (Object.keys(s.issues).length < demoIssues(this.d.now()).length)
      throw new AppError("validation", "Create the demo issues first");
    const pages = { ...s.pages };
    const svc = new DecisionService(this.d);
    for (const dec of demoDecisions(this.d.now())) {
      let pageId = pages[dec.id];
      if (!pageId) {
        const res = await withRetry(() =>
          this.d.user.requestConfluence(route`/wiki/api/v2/pages`, {
            method: "POST",
            headers: JSON_HEADERS,
            body: JSON.stringify({
              spaceId,
              status: "current",
              title: `Decision: ${dec.title} (demo)`,
              body: {
                representation: "atlas_doc_format",
                value: JSON.stringify(
                  pageAdf(dec.body, this.d.macro, this.d.newId()),
                ),
              },
            }),
          }),
        );
        if (!res.ok) throw await toAppError(res, "a demo page");
        pageId = String(((await res.json()) as { id: string }).id);
        // Record the page before anything else can fail, so a retry never duplicates it and Remove finds it.
        pages[dec.id] = pageId;
        await this.d.store.set({ ...s, spaceId, pages });
      }
      // From here every step is idempotent, so a retry finishes a half-built page.
      await withRetry(() =>
        this.d.app.requestConfluence(
          route`/wiki/rest/api/content/${pageId}/label`,
          {
            method: "POST",
            headers: JSON_HEADERS,
            body: JSON.stringify([{ prefix: "global", name: DEMO_LABEL }]),
          },
        ),
      );
      if (!(await svc.load(pageId)))
        await svc.create(
          pageId,
          {
            title: dec.title,
            ownerId: this.d.accountId,
            decidedOn: dec.decidedOn,
          },
          this.d.accountId,
        );
      const have = new Set(
        ((await svc.load(pageId))?.tripwires ?? []).map((t) => t.statement),
      );
      for (const t of dec.tripwires)
        if (!have.has(t.statement))
          await svc.addTripwire(
            pageId,
            t.statement,
            t.spec(s.issues, s.projectKey),
            this.d.accountId,
          );
    }
    return { ...s, spaceId, pages };
  }

  /** Saved state with the Revisit key read live from the decisions (it changes after later trips). */
  async state(): Promise<DemoState | null> {
    const s = await this.d.store.get();
    if (!s?.checked) return s;
    const svc = new DecisionService(this.d);
    let revisitKey: string | undefined;
    for (const pageId of Object.values(s.pages)) {
      const key = (await svc.load(pageId).catch(() => null))?.revisitIssueKey;
      if (key && !key.startsWith("pending:")) revisitKey = key;
    }
    return { ...s, revisitKey };
  }

  private async check(s: DemoState): Promise<DemoState> {
    const engine = new EngineService(this.d);
    let revisitKey: string | undefined;
    for (const pageId of Object.values(s.pages)) {
      const r = await engine.checkDecision(pageId);
      if (r?.revisitIssueKey && !r.revisitIssueKey.startsWith("pending:"))
        revisitKey = r.revisitIssueKey;
    }
    return { ...s, checked: true, revisitKey };
  }

  /** Move demo pages and the demo project to the trash, then forget them. */
  async remove(): Promise<{ pages: number; project: boolean }> {
    if (!(await this.isAdmin()))
      throw new AppError(
        "no_access",
        "Only Jira administrators can remove demo data",
      );
    const s = await this.d.store.get();
    if (!s) return { pages: 0, project: false };
    let pages = 0;
    const left: Record<string, string> = {};
    for (const [name, id] of Object.entries(s.pages)) {
      const res = await withRetry(() =>
        this.d.user.requestConfluence(route`/wiki/api/v2/pages/${id}`, {
          method: "DELETE",
        }),
      );
      if (res.ok || res.status === 404) pages++;
      else left[name] = id;
    }
    let project = false;
    if (s.projectCreated) {
      const res = await withRetry(() =>
        this.d.user.requestJira(
          route`/rest/api/3/project/${s.projectKey}?enableUndo=true`,
          { method: "DELETE" },
        ),
      );
      project = res.ok || res.status === 404;
      if (!project) {
        await this.d.store.set({ ...s, pages: left });
        throw await toAppError(res, "the demo project");
      }
    }
    if (Object.keys(left).length) {
      // Keep the pages we couldn't delete so "Remove demo data" can try them again.
      await this.d.store.set({ ...s, pages: left, projectCreated: false });
      throw new AppError(
        "no_access",
        `Couldn't move ${Object.keys(left).length} demo page(s) to the trash. Check you can delete pages in that space, then try again.`,
      );
    }
    await this.d.store.set(null);
    return { pages, project };
  }
}
