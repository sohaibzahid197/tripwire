import type { ProductClient, RequestInit, ResponseLike } from '../src/adapters/http';

/**
 * In-memory fake of the parts of Jira and Confluence Tripwire uses.
 * Routes arrive as strings because the test mocks `route` from @forge/api.
 */
export type FakeIssue = { key: string; summary: string; duedate: string | null; status: string; resolution: string | null };

export class FakeAtlassian implements ProductClient {
  pages = new Map<string, { title: string; labels: Set<string>; props: Map<string, { id: string; value: unknown; version: number }> }>();
  issues = new Map<string, FakeIssue>();
  issueProps = new Map<string, unknown>();
  counts = new Map<string, number>();
  calls: string[] = [];
  /** Force the next N property PUTs to fail with 409 (simulate concurrent edit). */
  conflictsToInject = 0;
  created: Array<{ key: string; fields: Record<string, unknown> }> = [];
  links: Array<[string, string]> = [];
  rejectAssignee = false;
  comments: Array<[string, string]> = [];
  doneTransition = true;
  issueTypes: Array<{ id: string; name: string; subtask?: boolean }> = [{ id: '10001', name: 'Sub-task', subtask: true }, { id: '10002', name: 'Task' }];
  failNext: { match: RegExp; status: number } | null = null;
  admin = true;
  createIssues = true;
  notEditors = new Set<string>(); // accounts that can't edit any page
  projects = new Set<string>();
  projectNames = new Map<string, string>();
  /** Keys of projects moved to the Jira trash: invisible, but the key can't be reused. */
  trashedProjects = new Set<string>();
  rejectDueOnCreate = false;
  deletedPages: string[] = [];
  bodies = new Map<string, string>();
  edits = new Map<string, { number: number; createdAt: string }>();
  hidden = new Set<string>(); // pages the user can't view (only meaningful when used as the user client)
  private seq = 1;

  addPage(id: string, title = `Page ${id}`) {
    this.pages.set(id, { title, labels: new Set(), props: new Map() });
  }
  addIssue(i: Partial<FakeIssue> & { key: string }) {
    this.issues.set(i.key, { summary: i.key, duedate: null, status: 'To Do', resolution: null, ...i });
  }

  async requestJira(r: unknown, init: RequestInit = {}): Promise<ResponseLike> {
    return this.handle('jira', String(r), init);
  }
  async requestConfluence(r: unknown, init: RequestInit = {}): Promise<ResponseLike> {
    return this.handle('confluence', String(r), init);
  }

  private async handle(product: string, path: string, init: RequestInit): Promise<ResponseLike> {
    const method = init.method ?? 'GET';
    this.calls.push(`${method} ${path}`);
    if (this.failNext && this.failNext.match.test(path)) {
      const status = this.failNext.status;
      this.failNext = null;
      return res(status, { message: 'injected' });
    }
    const body = init.body ? JSON.parse(init.body) : undefined;
    let m: RegExpMatchArray | null;
    if ((m = path.match(/^\/wiki\/rest\/api\/content\/(\w+)\/permission\/check$/)) && method === 'POST') {
      return res(200, { hasPermission: this.pages.has(m[1]!) && !this.notEditors.has(body.subject.identifier) });
    }

    // ---- Confluence ----
    if ((m = path.match(/^\/wiki\/api\/v2\/pages\/(\w+)\/properties\?key=(\w+)$/)) && method === 'GET') {
      const page = this.pages.get(m[1]!);
      if (!page) return res(404, {});
      const p = page.props.get(m[2]!);
      return res(200, { results: p ? [{ id: p.id, key: m[2], value: p.value, version: { number: p.version } }] : [] });
    }
    if ((m = path.match(/^\/wiki\/api\/v2\/pages\/(\w+)\/properties$/)) && method === 'POST') {
      const page = this.pages.get(m[1]!);
      if (!page) return res(404, {});
      if (page.props.has(body.key)) return res(409, {});
      const p = { id: `prop${this.seq++}`, value: body.value, version: 1 };
      page.props.set(body.key, p);
      return res(200, { id: p.id, version: { number: 1 } });
    }
    if ((m = path.match(/^\/wiki\/api\/v2\/pages\/(\w+)\/properties\/(\w+)$/)) && method === 'PUT') {
      const page = this.pages.get(m[1]!);
      const p = page && [...page.props.values()].find((x) => x.id === m![2]);
      if (!p) return res(404, {});
      if (this.conflictsToInject > 0) {
        this.conflictsToInject--;
        p.version++; // someone else saved
        return res(409, {});
      }
      if (body.version.number !== p.version + 1) return res(409, {});
      p.value = body.value;
      p.version = body.version.number;
      return res(200, { id: p.id, version: { number: p.version } });
    }
    if ((m = path.match(/^\/wiki\/api\/v2\/pages\/(\w+)\/labels/)) && method === 'GET') {
      const page = this.pages.get(m[1]!);
      return page ? res(200, { results: [...page.labels].map((name) => ({ name })) }) : res(404, {});
    }
    if ((m = path.match(/^\/wiki\/rest\/api\/content\/(\w+)\/label$/)) && method === 'POST') {
      const page = this.pages.get(m[1]!);
      if (!page) return res(404, {});
      (body as Array<{ name: string }>).forEach((l) => page.labels.add(l.name));
      return res(200, {});
    }
    if ((m = path.match(/^\/wiki\/rest\/api\/content\/(\w+)\/label\?name=([\w-]+)$/)) && method === 'DELETE') {
      const page = this.pages.get(m[1]!);
      if (!page || !page.labels.delete(m[2]!)) return res(404, {});
      return res(204, {});
    }
    if ((m = path.match(/^\/wiki\/api\/v2\/pages\/(\w+)$/)) && method === 'GET') {
      return this.pages.has(m[1]!) && !this.hidden.has(m[1]!) ? res(200, { id: m[1], title: this.pages.get(m[1]!)!.title, version: this.edits.get(m[1]!) ?? { number: 1, createdAt: '2026-11-01T09:00:00Z' }, _links: { base: 'https://x.atlassian.net/wiki', webui: `/pages/${m[1]}` } }) : res(404, {});
    }
    if (path.startsWith('/wiki/rest/api/search?') && method === 'GET') {
      const q = new URLSearchParams(path.split('?')[1]);
      const cql = q.get('cql') ?? '';
      const must = [...cql.matchAll(/label = "([\w-]+)"/g)].map((x) => x[1]!);
      const mustNot = [...cql.matchAll(/label != "([\w-]+)"/g)].map((x) => x[1]!);
      const all = [...this.pages.entries()].filter(([id, p]) => !this.hidden.has(id) && must.every((l) => p.labels.has(l)) && !mustNot.some((l) => p.labels.has(l)));
      const start = Number(q.get('start') ?? 0);
      const limit = Number(q.get('limit') ?? 25);
      const slice = all.slice(start, start + limit);
      return res(200, { results: slice.map(([id, p]) => ({ content: { id, title: p.title, space: { key: 'EO' } } })), totalSize: all.length });
    }

    if (path === '/wiki/api/v2/pages' && method === 'POST') {
      const id = String(5000 + this.pages.size);
      this.addPage(id, body.title);
      return res(200, { id });
    }
    if ((m = path.match(/^\/wiki\/api\/v2\/pages\/(\w+)$/)) && method === 'DELETE') {
      this.deletedPages.push(m[1]!);
      return this.pages.delete(m[1]!) ? res(204, {}) : res(404, {});
    }
    if ((m = path.match(/^\/wiki\/api\/v2\/pages\/(\w+)\?body-format=storage$/)) && method === 'GET') {
      if (!this.pages.has(m[1]!) || this.hidden.has(m[1]!)) return res(404, {});
      return res(200, { id: m[1], body: { storage: { value: this.bodies.get(m[1]!) ?? '' } } });
    }
    if (path.startsWith('/wiki/api/v2/spaces') && method === 'GET') {
      return res(200, { results: [{ id: '9', key: '~me', name: 'Me', type: 'personal' }, { id: '753665', key: 'EO', name: 'Engineering', type: 'onboarding' }] });
    }

    // ---- Jira ----
    if (path === '/rest/api/3/serverInfo') return res(200, { baseUrl: 'https://x.atlassian.net' });
    if (path.startsWith('/rest/api/3/user?accountId=')) return res(200, { displayName: 'Dana Owner' });
    if (path.startsWith('/rest/api/3/mypermissions')) {
      return res(200, { permissions: { ADMINISTER: { havePermission: this.admin }, CREATE_ISSUES: { havePermission: this.createIssues } } });
    }
    if ((m = path.match(/^\/rest\/api\/3\/project\/(\w+)/))) {
      if (method === 'GET') return this.projects.has(m[1]!) ? res(200, { key: m[1], name: this.projectNames.get(m[1]!) ?? 'Other' }) : res(404, {});
      if (method === 'DELETE') return this.projects.delete(m[1]!) ? (this.trashedProjects.add(m[1]!), res(204, {})) : res(404, {});
    }
    if (path === '/rest/api/3/project' && method === 'POST') {
      if (this.projects.has(body.key) || this.trashedProjects.has(body.key)) return res(400, { errorMessages: [], errors: { projectKey: `Project '${body.key}' uses this project key.` } });
      this.projects.add(body.key);
      this.projectNames.set(body.key, body.name);
      return res(201, { key: body.key });
    }
    if ((m = path.match(/^\/rest\/api\/3\/issue\/([\w-]+)$/)) && method === 'PUT') {
      const i = this.issues.get(m[1]!);
      if (!i) return res(404, {});
      Object.assign(i, body.fields);
      return res(204, {});
    }
    if (path === '/rest/api/3/search/jql' && method === 'POST') {
      const keys = (body.jql as string).replace(/^key in \(|\)$/g, '').split(',');
      if (keys.some((k) => !this.issues.has(k)) && keys.length > 1) return res(400, { errorMessages: ['An issue key does not exist'] });
      if (keys.length === 1 && !this.issues.has(keys[0]!)) return res(400, { errorMessages: [`Issue ${keys[0]} does not exist`] });
      return res(200, {
        issues: keys.map((k) => {
          const i = this.issues.get(k)!;
          return { key: k, fields: { summary: i.summary, duedate: i.duedate, status: { name: i.status }, resolution: i.resolution ? { name: i.resolution } : null } };
        }),
      });
    }
    if ((m = path.match(/^\/rest\/api\/3\/issue\/([\w-]+)\?fields=/)) && method === 'GET') {
      const i = this.issues.get(m[1]!);
      if (!i) return res(404, {});
      return res(200, { key: i.key, fields: { statusCategory: { key: i.resolution ? 'done' : 'indeterminate' }, summary: i.summary, duedate: i.duedate, status: { name: i.status }, resolution: i.resolution ? { name: i.resolution } : null } });
    }
    if (path === '/rest/api/3/search/approximate-count' && method === 'POST') {
      if (!this.counts.has(body.jql)) return res(400, { errorMessages: ['Error in the JQL Query'] });
      return res(200, { count: this.counts.get(body.jql) });
    }
    if ((m = path.match(/^\/rest\/api\/3\/issue\/([\w-]+)\/properties\/([\w-]+)$/))) {
      const id = `${m[1]}/${m[2]}`;
      if (!this.issues.has(m[1]!)) return res(404, {});
      if (method === 'GET') return this.issueProps.has(id) ? res(200, { key: m[2], value: this.issueProps.get(id) }) : res(404, {});
      if (method === 'PUT') {
        this.issueProps.set(id, body);
        return res(200, {});
      }
      if (method === 'DELETE') return this.issueProps.delete(id) ? res(204, {}) : res(404, {});
    }
    if ((m = path.match(/^\/rest\/api\/3\/issue\/createmeta\/(\w+)\/issuetypes$/))) {
      return res(200, { issueTypes: this.issueTypes });
    }
    if (path === '/rest/api/3/issue' && method === 'POST') {
      if (this.rejectAssignee && body.fields.assignee) return res(400, { errors: { assignee: 'cannot be assigned' } });
      if (this.rejectDueOnCreate && body.fields.duedate) return res(400, { errors: { duedate: 'not on screen' } });
      const proj = body.fields.project.key as string;
      const key = `${proj}-${900 + this.created.length + 1}`;
      this.created.push({ key, fields: body.fields });
      this.addIssue({ key, summary: body.fields.summary, duedate: body.fields.duedate ?? null });
      return res(201, { key });
    }
    if ((m = path.match(/^\/rest\/api\/3\/issue\/([\w-]+)\/comment$/)) && method === 'POST') {
      this.comments.push([m[1]!, body.body.content[0].content[0].text]);
      return res(201, {});
    }
    if ((m = path.match(/^\/rest\/api\/3\/issue\/([\w-]+)\/transitions$/))) {
      if (method === 'GET')
        return res(200, { transitions: [{ id: '11', to: { statusCategory: { key: 'indeterminate' } } }, ...(this.doneTransition ? [{ id: '31', to: { statusCategory: { key: 'done' } } }] : [])] });
      if (body.transition.id !== '31') return res(400, {});
      this.issues.get(m[1]!)!.resolution = 'Done';
      return res(204, {});
    }
    if (path === '/rest/api/3/issueLink' && method === 'POST') {
      this.links.push([body.inwardIssue.key, body.outwardIssue.key]);
      return res(201, {});
    }
    return res(599, { message: `FakeAtlassian: unhandled ${product} ${method} ${path}` });
  }
}

function res(status: number, body: unknown, headers: Record<string, string> = {}): ResponseLike {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
    headers: { get: (n: string) => headers[n] ?? null },
  };
}
