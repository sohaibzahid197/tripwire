import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';

const JQL = 'created >= -3650d';
const PROP = 'tripwire-links';

async function countIssues() {
  const res = await api.asApp().requestJira(route`/rest/api/3/search/approximate-count`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ jql: JQL }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`Jira ${res.status}: ${JSON.stringify(body)}`);
  return body.count;
}

async function runCheck(source) {
  const run = { source, jql: JQL, at: new Date().toISOString() };
  try { run.count = await countIssues(); } catch (e) { run.error = String(e.message || e); }
  const history = (await kvs.get('history')) || [];
  history.unshift(run);
  await kvs.set('history', history.slice(0, 20));
  console.log('tripwire-poc run', JSON.stringify(run));
  return run;
}

// Shared store experiment: write/read a Jira issue entity property.
async function writeLink(issueKey, decision) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/properties/${PROP}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decisions: [decision] }),
  });
  if (!res.ok) throw new Error(`PUT property ${res.status}: ${await res.text()}`);
  return { ok: true, issueKey, decision };
}

async function readLink(issueKey) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/properties/${PROP}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET property ${res.status}`);
  return (await res.json()).value;
}

async function linkedViaJql() {
  const res = await api.asApp().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ jql: `tripwireDecision is not EMPTY`, fields: ['summary'], maxResults: 10 }),
  });
  const body = await res.json();
  if (!res.ok) return { error: `${res.status} ${JSON.stringify(body)}` };
  return { keys: (body.issues || []).map((i) => i.key) };
}

async function twgProbe() {
  try {
    const r = await api.asUser().requestTeamworkGraph('query tripwire_probe { __typename }', {}, null, null, {});
    const text = await r.text();
    return { status: r.status, body: text.slice(0, 400) };
  } catch (e) { return { error: String(e.message || e) }; }
}

const resolver = new Resolver();
resolver.define('getState', async ({ context }) => {
  const issueKey = context.extension?.issue?.key;
  return {
    history: (await kvs.get('history')) || [],
    issueKey,
    link: issueKey ? await readLink(issueKey).catch((e) => ({ error: e.message })) : undefined,
  };
});
resolver.define('runNow', async ({ context }) => runCheck(`manual:${context.moduleKey}`));
resolver.define('linkIssue', async ({ payload, context }) =>
  writeLink(payload.issueKey, { id: 'dec-1', title: 'Launch in Q2', from: context.moduleKey, at: new Date().toISOString() }));
resolver.define('jqlLinked', async () => linkedViaJql());
resolver.define('twgProbe', async () => twgProbe());
async function writePageProp(pageId, ownerId) {
  const value = { v: 1, id: `dec_${pageId}`, title: 'Launch in Q2', ownerId, health: 'at_risk', lastCheckedAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z') };
  const list = await api.asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}/properties?key=tripwire_decision`);
  const existing = (await list.json()).results?.[0];
  const res = existing
    ? await api.asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}/properties/${existing.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'tripwire_decision', value, version: { number: existing.version.number + 1 } }) })
    : await api.asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}/properties`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'tripwire_decision', value }) });
  return { status: res.status, body: (await res.text()).slice(0, 200) };
}
async function cqlSearch(asUser) {
  const cql = 'tripwire_health = "at_risk"';
  const client = asUser ? api.asUser() : api.asApp();
  const res = await client.requestConfluence(route`/wiki/rest/api/search?cql=${cql}&limit=10`);
  const body = await res.json();
  return { status: res.status, results: (body.results || []).map((r) => r.content?.id + ':' + r.title), error: body.message };
}
resolver.define('pagePropWrite', async ({ context }) => writePageProp(context.extension.content.id, context.accountId));
resolver.define('cqlAsUser', async () => cqlSearch(true));
export const handler = resolver.getDefinitions();

export const cron = async () => { await runCheck('scheduled'); return { statusCode: 200 }; };

export async function listChecks(payload) {
  const limit = Number(payload?.limit) || 5;
  const history = ((await kvs.get('history')) || []).slice(0, limit);
  const linked = await linkedViaJql();
  return { runs: history, issuesLinkedToDecisions: linked, note: 'POC data. Counts are live Jira approximate counts.' };
}
