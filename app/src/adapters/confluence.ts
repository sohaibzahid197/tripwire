import { route } from '@forge/api';
import type { Decision, Health, Observation } from '../domain/types';
import { sanitizeDecision } from '../domain/validate';
import { AppError, JSON_HEADERS, toAppError, withRetry, type ProductClient } from './http';

export const PROPERTY_KEY = 'tripwire_decision';
export const LABEL_DECISION = 'tripwire-decision';
export const HEALTH_LABELS: Record<Health, string> = {
  healthy: 'tripwire-healthy',
  at_risk: 'tripwire-at-risk',
  needs_review: 'tripwire-needs-review',
  superseded: 'tripwire-superseded',
};

export type StoredDecision = { decision: Decision; propertyId: string; version: number };

type PropertyList = { results?: Array<{ id: string; key: string; value: unknown; version: { number: number } }> };

/** Read the decision stored on a page, or null if the page has none. */
export async function getDecision(client: ProductClient, pageId: string): Promise<StoredDecision | null> {
  const res = await withRetry(() =>
    client.requestConfluence(route`/wiki/api/v2/pages/${pageId}/properties?key=${PROPERTY_KEY}`, { headers: JSON_HEADERS }),
  );
  if (!res.ok) throw await toAppError(res, 'the decision page');
  const body = (await res.json()) as PropertyList;
  const p = body.results?.find((r) => r.key === PROPERTY_KEY);
  if (!p) return null;
  const decision = sanitizeDecision(p.value);
  if (!decision) return null;
  return { decision, propertyId: p.id, version: p.version.number };
}

/** Create or update the decision property. Throws AppError('conflict') on a version clash. */
export async function putDecision(
  client: ProductClient,
  pageId: string,
  decision: Decision,
  existing: { propertyId: string; version: number } | null,
): Promise<StoredDecision> {
  const res = existing
    ? await withRetry(() =>
        client.requestConfluence(route`/wiki/api/v2/pages/${pageId}/properties/${existing.propertyId}`, {
          method: 'PUT',
          headers: JSON_HEADERS,
          body: JSON.stringify({ key: PROPERTY_KEY, value: decision, version: { number: existing.version + 1 } }),
        }),
        { write: true },
      )
    : await withRetry(() =>
        client.requestConfluence(route`/wiki/api/v2/pages/${pageId}/properties`, {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify({ key: PROPERTY_KEY, value: decision }),
        }),
        { write: true },
      );
  if (!res.ok) throw await toAppError(res, 'the decision');
  const body = (await res.json()) as { id: string; version: { number: number } };
  return { decision, propertyId: body.id, version: body.version.number };
}

/** Ensure the page carries tripwire-decision and exactly one health label. */
export async function syncLabels(client: ProductClient, pageId: string, health: Health, current: string[]): Promise<void> {
  const want = new Set([LABEL_DECISION, HEALTH_LABELS[health]]);
  const healthLabels = new Set(Object.values(HEALTH_LABELS));
  const toAdd = [...want].filter((l) => !current.includes(l));
  const toRemove = current.filter((l) => healthLabels.has(l) && !want.has(l));
  if (toAdd.length) {
    const res = await withRetry(() =>
      client.requestConfluence(route`/wiki/rest/api/content/${pageId}/label`, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify(toAdd.map((name) => ({ prefix: 'global', name }))),
      }),
      { write: true },
    );
    if (!res.ok) throw await toAppError(res, 'page labels');
  }
  for (const name of toRemove) {
    const res = await withRetry(() =>
      client.requestConfluence(route`/wiki/rest/api/content/${pageId}/label?name=${name}`, { method: 'DELETE' }),
    );
    if (!res.ok && res.status !== 404) throw await toAppError(res, 'page labels');
  }
}

export async function getLabels(client: ProductClient, pageId: string): Promise<string[]> {
  const res = await withRetry(() =>
    client.requestConfluence(route`/wiki/api/v2/pages/${pageId}/labels?limit=100`, { headers: JSON_HEADERS }),
  );
  if (!res.ok) throw await toAppError(res, 'page labels');
  const body = (await res.json()) as { results?: Array<{ name: string }> };
  return (body.results ?? []).map((l) => l.name);
}

export type PageSummary = { id: string; title: string; spaceKey?: string };

/**
 * Find decision pages via CQL on labels. Use asUser() for anything shown to people,
 * so Confluence filters out pages they can't view.
 */
export async function searchDecisionPages(
  client: ProductClient,
  opts: { health?: Health; includeSuperseded?: boolean; start?: number; limit?: number; order?: 'created' } = {},
): Promise<{ pages: PageSummary[]; next: number | null }> {
  const parts = [`type = page`, `label = "${LABEL_DECISION}"`];
  if (opts.health) parts.push(`label = "${HEALTH_LABELS[opts.health]}"`);
  else if (!opts.includeSuperseded) parts.push(`label != "${HEALTH_LABELS.superseded}"`);
  // The hourly run pages by offset, so it needs an order that checking a page can't change.
  const cql = `${parts.join(' AND ')} ORDER BY ${opts.order === 'created' ? 'created ASC' : 'lastmodified DESC'}`;
  const start = opts.start ?? 0;
  const limit = Math.min(opts.limit ?? 25, 100);
  const res = await withRetry(() =>
    client.requestConfluence(route`/wiki/rest/api/search?cql=${cql}&start=${start}&limit=${limit}&expand=content.space`, {
      headers: JSON_HEADERS,
    }),
  );
  if (!res.ok) throw await toAppError(res, 'decision search');
  const body = (await res.json()) as {
    results?: Array<{ content?: { id: string; title: string; space?: { key: string } } }>;
    size?: number;
    totalSize?: number;
  };
  const pages = (body.results ?? [])
    .filter((r) => r.content?.id)
    .map((r) => ({ id: r.content!.id, title: r.content!.title, spaceKey: r.content!.space?.key }));
  const total = body.totalSize ?? 0;
  return { pages, next: start + pages.length < total && pages.length > 0 ? start + pages.length : null };
}

/** True if the client's user can view the page (use with asUser()). */
export async function canViewPage(client: ProductClient, pageId: string): Promise<boolean> {
  const res = await withRetry(() => client.requestConfluence(route`/wiki/api/v2/pages/${pageId}`, { headers: JSON_HEADERS }));
  if (res.ok) return true;
  if (res.status === 404 || res.status === 403 || res.status === 401) return false;
  throw await toAppError(res, 'the page');
}

/** True if the given user may edit the page. Asked as the app so it works for any caller. */
export async function canEditPage(client: ProductClient, pageId: string, accountId: string): Promise<boolean> {
  const res = await withRetry(() =>
    client.requestConfluence(route`/wiki/rest/api/content/${pageId}/permission/check`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ subject: { type: 'user', identifier: accountId }, operation: 'update' }),
    }),
  );
  if (!res.ok) throw await toAppError(res, 'page permissions');
  const body = (await res.json()) as { hasPermission?: boolean };
  return body.hasPermission === true;
}

export function isConflict(e: unknown): boolean {
  return e instanceof AppError && e.code === 'conflict';
}

/** Latest version of a page, for the page-changed tripwire. */
export async function getPageVersion(client: ProductClient, pageId: string): Promise<Observation & { kind: 'page' }> {
  try {
    const res = await withRetry(() => client.requestConfluence(route`/wiki/api/v2/pages/${pageId}`, { headers: JSON_HEADERS }));
    if (res.status === 404 || res.status === 403) return { kind: 'page', found: false, reason: 'not_found' };
    if (!res.ok) return { kind: 'page', found: false, reason: 'error' };
    const b = (await res.json()) as { title?: string; version?: { number?: number; createdAt?: string } };
    if (!b.version?.createdAt) return { kind: 'page', found: false, reason: 'error' };
    return { kind: 'page', found: true, version: b.version.number ?? 0, editedAt: b.version.createdAt, title: b.title ?? `Page ${pageId}` };
  } catch {
    return { kind: 'page', found: false, reason: 'error' };
  }
}

/** Absolute browser URL of a page, or null if unknown. */
export async function pageUrl(client: ProductClient, pageId: string): Promise<string | null> {
  const res = await withRetry(() => client.requestConfluence(route`/wiki/api/v2/pages/${pageId}`, { headers: JSON_HEADERS }));
  if (!res.ok) return null;
  const body = (await res.json()) as { _links?: { base?: string; webui?: string } };
  return body._links?.base && body._links.webui ? body._links.base + body._links.webui : null;
}
