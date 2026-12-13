import { route } from '@forge/api';
import type { Observation } from '../domain/types';
import { JSON_HEADERS, toAppError, withRetry, type ProductClient } from './http';

export const ISSUE_PROPERTY = 'tripwire-links';
const BATCH = 100;

export type IssueFacts = { key: string; summary: string; dueDate: string | null; status: string; resolution: string | null };

type IssueFields = { summary?: string; duedate?: string | null; status?: { name: string }; resolution?: { name: string } | null };
type SearchBody = {
  issues?: Array<{ key: string; fields: IssueFields }>;
  nextPageToken?: string;
};

/**
 * Fetch due date / status / resolution for many issues in batches of 100.
 * Keys missing from the result are reported as not found (Jira doesn't distinguish
 * "deleted" from "no permission" in search results).
 */
export async function fetchIssues(client: ProductClient, keys: string[]): Promise<Map<string, Observation & { kind: 'issue' }>> {
  const unique = [...new Set(keys)];
  const out = new Map<string, Observation & { kind: 'issue' }>();
  for (let i = 0; i < unique.length; i += BATCH) {
    const batch = unique.slice(i, i + BATCH);
    const res = await withRetry(() =>
      client.requestJira(route`/rest/api/3/search/jql`, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({
          jql: `key in (${batch.join(',')})`,
          fields: ['summary', 'duedate', 'status', 'resolution'],
          maxResults: BATCH,
        }),
      }),
    );
    if (!res.ok) {
      // A key that doesn't exist makes the whole JQL fail with 400. Fall back to one-by-one.
      if (res.status === 400 && batch.length > 1) {
        for (const key of batch) {
          const single = await fetchIssues(client, [key]);
          single.forEach((v, k) => out.set(k, v));
        }
        continue;
      }
      const err = await toAppError(res, 'Jira issues');
      const reason = res.status === 400 ? 'not_found' : err.code === 'no_access' ? 'no_access' : 'error';
      batch.forEach((k) => out.set(k, { kind: 'issue', found: false, reason, message: err.userMessage }));
      continue;
    }
    const body = (await res.json()) as SearchBody;
    for (const issue of body.issues ?? []) {
      out.set(issue.key, {
        kind: 'issue',
        found: true,
        dueDate: issue.fields.duedate ?? null,
        status: issue.fields.status?.name ?? 'Unknown',
        resolution: issue.fields.resolution?.name ?? null,
      });
    }
    batch.forEach((k) => {
      if (!out.has(k)) out.set(k, { kind: 'issue', found: false, reason: 'not_found' });
    });
  }
  return out;
}

/** Look up one issue for previews / the editor (includes summary). */
export async function getIssueFacts(client: ProductClient, key: string): Promise<IssueFacts | null> {
  const res = await withRetry(() =>
    client.requestJira(route`/rest/api/3/issue/${key}?fields=summary,duedate,status,resolution`, { headers: JSON_HEADERS }),
  );
  if (res.status === 404 || res.status === 403) return null;
  if (!res.ok) throw await toAppError(res, key);
  const body = (await res.json()) as { key: string; fields: IssueFields };
  return {
    key: body.key,
    summary: body.fields.summary ?? '',
    dueDate: body.fields.duedate ?? null,
    status: body.fields.status?.name ?? 'Unknown',
    resolution: body.fields.resolution?.name ?? null,
  };
}

/** Approximate count of issues matching JQL (fast, cheap). */
export async function countJql(client: ProductClient, jql: string): Promise<Observation & { kind: 'count' }> {
  const res = await withRetry(() =>
    client.requestJira(route`/rest/api/3/search/approximate-count`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ jql }),
    }),
  );
  if (!res.ok) {
    const err = await toAppError(res, 'JQL');
    return { kind: 'count', ok: false, message: err.userMessage };
  }
  const body = (await res.json()) as { count?: number };
  if (typeof body.count !== 'number') return { kind: 'count', ok: false, message: 'Jira returned no count' };
  return { kind: 'count', ok: true, count: body.count };
}

// ---- Issue property: which decisions depend on this issue ----

/** Stored on the Jira issue, which every viewer of the issue can read: ids only, never titles. */
export type IssueLink = { id: string; pageId: string; tripwireIds: string[] };
export type IssueLinks = { decisions: IssueLink[] };

export async function getIssueLinks(client: ProductClient, key: string): Promise<IssueLinks> {
  const res = await withRetry(() =>
    client.requestJira(route`/rest/api/3/issue/${key}/properties/${ISSUE_PROPERTY}`, { headers: JSON_HEADERS }),
  );
  if (res.status === 404) return { decisions: [] };
  if (!res.ok) throw await toAppError(res, `links on ${key}`);
  const body = (await res.json()) as { value?: IssueLinks };
  return { decisions: Array.isArray(body.value?.decisions) ? body.value!.decisions : [] };
}

async function putIssueLinks(client: ProductClient, key: string, links: IssueLinks): Promise<void> {
  if (links.decisions.length === 0) {
    const res = await withRetry(() =>
      client.requestJira(route`/rest/api/3/issue/${key}/properties/${ISSUE_PROPERTY}`, { method: 'DELETE' }),
    );
    if (!res.ok && res.status !== 404) throw await toAppError(res, `links on ${key}`);
    return;
  }
  const res = await withRetry(() =>
    client.requestJira(route`/rest/api/3/issue/${key}/properties/${ISSUE_PROPERTY}`, {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify(links),
    }),
  );
  if (!res.ok) throw await toAppError(res, `links on ${key}`);
}

/** Insert/replace this decision's entry on an issue, or remove it when tripwireIds is empty. */
export async function upsertIssueLink(client: ProductClient, key: string, link: IssueLink): Promise<void> {
  const current = await getIssueLinks(client, key);
  const others = current.decisions.filter((d) => d.id !== link.id);
  const next = link.tripwireIds.length ? [...others, link] : others;
  const unchanged = JSON.stringify(next) === JSON.stringify(current.decisions);
  if (!unchanged) await putIssueLinks(client, key, { decisions: next });
}

// ---- Revisit work item ----

/** Is the issue still open? null if it no longer exists or we can't see it. */
/** True if the client's user may create issues in the project (use with asUser()). */
export async function canCreateIn(client: ProductClient, projectKey: string): Promise<boolean> {
  const res = await withRetry(() => client.requestJira(route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=CREATE_ISSUES`, { headers: JSON_HEADERS }));
  if (!res.ok) return false;
  const body = (await res.json()) as { permissions?: { CREATE_ISSUES?: { havePermission?: boolean } } };
  return body.permissions?.CREATE_ISSUES?.havePermission === true;
}

/** true = open, false = done, null = deleted (404). Throws on other errors (e.g. 403). */
export async function isIssueOpen(client: ProductClient, key: string): Promise<boolean | null> {
  const res = await withRetry(() => client.requestJira(route`/rest/api/3/issue/${key}?fields=statusCategory`, { headers: JSON_HEADERS }));
  if (res.status === 404) return null;
  if (!res.ok) throw await toAppError(res, key);
  const body = (await res.json()) as { fields?: { statusCategory?: { key?: string } } };
  return body.fields?.statusCategory?.key !== 'done';
}

/** Pick a normal (non-subtask) issue type for the project, preferring Task. */
export async function pickIssueType(client: ProductClient, projectKey: string): Promise<string | null> {
  const res = await withRetry(() =>
    client.requestJira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`, { headers: JSON_HEADERS }),
  );
  if (!res.ok) return null;
  const body = (await res.json()) as { issueTypes?: Array<{ id: string; name: string; subtask?: boolean }>; values?: Array<{ id: string; name: string; subtask?: boolean }> };
  const types = (body.issueTypes ?? body.values ?? []).filter((t) => !t.subtask);
  return (types.find((t) => t.name === 'Task') ?? types[0])?.id ?? null;
}

export type NewIssue = { projectKey: string; issueTypeId: string; summary: string; description: unknown; assigneeId?: string };

/** Create an issue. If the assignee can't be assigned, retry once unassigned. */
export async function createIssue(client: ProductClient, n: NewIssue): Promise<string> {
  const send = (assignee?: string) =>
    withRetry(() =>
      client.requestJira(route`/rest/api/3/issue`, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({
          fields: {
            project: { key: n.projectKey },
            issuetype: { id: n.issueTypeId },
            summary: n.summary,
            description: n.description,
            ...(assignee ? { assignee: { accountId: assignee } } : {}),
          },
        }),
      }),
      { write: true },
    );
  let res = await send(n.assigneeId);
  if (res.status === 400 && n.assigneeId) res = await send();
  if (!res.ok) throw await toAppError(res, 'the Revisit item');
  return ((await res.json()) as { key: string }).key;
}

/** Link two issues with "Relates". Failures are not fatal. */
export async function linkIssues(client: ProductClient, from: string, to: string): Promise<boolean> {
  const res = await withRetry(() =>
    client.requestJira(route`/rest/api/3/issueLink`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ type: { name: 'Relates' }, inwardIssue: { key: from }, outwardIssue: { key: to } }),
    }),
    { write: true },
  );
  return res.ok;
}

/** Add a plain-text comment. Returns false if Jira refused. */
export async function addComment(client: ProductClient, key: string, text: string): Promise<boolean> {
  const res = await withRetry(() =>
    client.requestJira(route`/rest/api/3/issue/${key}/comment`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } }),
    }),
    { write: true },
  );
  return res.ok;
}

/** Move the issue to a Done-category status if the workflow allows it from here. */
export async function transitionToDone(client: ProductClient, key: string): Promise<boolean> {
  const res = await withRetry(() => client.requestJira(route`/rest/api/3/issue/${key}/transitions`, { headers: JSON_HEADERS }));
  if (!res.ok) return false;
  const body = (await res.json()) as { transitions?: Array<{ id: string; to?: { statusCategory?: { key?: string } } }> };
  const done = body.transitions?.find((t) => t.to?.statusCategory?.key === 'done');
  if (!done) return false;
  const r2 = await withRetry(() =>
    client.requestJira(route`/rest/api/3/issue/${key}/transitions`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ transition: { id: done.id } }),
    }),
    { write: true },
  );
  return r2.ok;
}
