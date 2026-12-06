# Tripwire — Architecture

Gate 2 draft, 5 Dec 2026. Built on findings in TECHNICAL_FEASIBILITY.md.

## 1. Principles
One Forge app, installed in Confluence and Jira. No external services, no egress, no LLM. Pure domain core, thin Atlassian adapters. Data lives **on the Atlassian objects themselves** so both installations and Rovo can reach it and Atlassian enforces permissions.

## 2. System diagram
```
                       ┌──────────────── Forge app "Tripwire" (Runs on Atlassian) ───────────────┐
 Confluence page ──► macro (UI Kit) ─┐                                                           │
 Confluence ──► global page register ─┤                                                          │
 Confluence ──► admin settings ───────┼──► resolvers ──► application services ──► domain core   │
 Jira issue ──► issue panel + glance ─┤                       │                  (pure TS:      │
 Rovo chat ──► rovo:agent ─► actions ─┤                       │                   evaluator,    │
 MCP clients ─► rovo:mcp ─► actions ──┘                       │                   health FSM)   │
                                                              ▼                                 │
 scheduledTrigger (hourly) ─► planner ─► async queue (batches, ≤900 s) ─► evaluator ─► writers  │
                                                              │                                 │
        ┌─────────────────────────────┬───────────────────────┴──────────────┐                 │
        ▼                             ▼                                      ▼                 │
 Confluence content property   Jira issue entity property            Forge KVS (Confluence   │
 "tripwire-decision" on page   "tripwire-links" on each issue        install): run cursor,   │
 (source of truth, CQL-indexed) (JQL-indexed mirror)                  locks, dedupe keys      │
                                                                                               │
 Jira REST: issue GET, approximate-count, search/jql, create issue, transitions, comments      │
 └─────────────────────────────────────────────────────────────────────────────────────────────┘
```

## 3. Why data lives in properties (key decision)
POC-1 proved KVS is separate per installation, and POC-2 showed a Rovo agent called from Jira reads Jira's KVS. Storing the decision as a **Confluence content property** (indexed via `confluence:contentProperty` so CQL can query it) and dependency links as a **Jira issue property** (indexed via `jira:entityProperty`, proven in POC-2) means:
- Any installation, and any Rovo/MCP action, reads the same data through `requestConfluence`/`requestJira`.
- Listing via CQL/JQL **as the user** gives permission filtering for free (users can't search pages they can't see).
- Uninstall-safe, inspectable, no custom DB.
**Updated after POC-3 (D8):** CQL on the indexed property alias failed, so discovery uses Confluence **labels** (`tripwire-decision` + one health label), searched with CQL as the user; the decision data stays in the page property `tripwire_decision`. Search index lag is ~1 min.

## 4. Data model
### Content property `tripwire_decision` (on the decision page, ≤ 32 KB)
```ts
type Decision = {
  v: 1; id: string;            // "dec_<pageId>"
  title: string; ownerId: string; decidedOn: string;   // ISO date
  health: 'healthy'|'at_risk'|'needs_review'|'superseded';
  supersededBy?: string;       // pageId
  tripwires: Tripwire[];       // ≤ 10
  revisitIssueKey?: string;
  history: HistoryEntry[];     // ≤ 50, newest first
  lastCheckedAt?: string; lastError?: string;
};
type Tripwire = {
  id: string; statement: string;
  kind: 'issue_date'|'issue_status'|'jql_count'|'review_date'|'page_changed';
  params: IssueDateParams|IssueStatusParams|JqlCountParams|ReviewDateParams;
  state: 'ok'|'tripped'|'unknown';
  baseline?: Observed; last?: Observed;    // value + at
  trippedAt?: string;
};
type HistoryEntry = { at: string; by: 'system'|string; type: 'created'|'tripped'|'recovered_data'|'unknown'|'reaffirmed'|'revised'|'superseded'|'revisit_created'; tripwireId?: string; detail: string };
```
Discovery labels: `tripwire-decision` + one of `tripwire-healthy` / `tripwire-at-risk` / `tripwire-needs-review` / `tripwire-superseded` (kept in sync on every health change).

### Issue property `tripwire-links` (on each referenced issue)
```ts
{ decisions: [{ id, pageId, title, health, tripwireIds: string[] }] }   // JQL alias: tripwireDecision, tripwireHealth
```
Written whenever a tripwire referencing the issue is added/removed or health changes. Title copied for display, but shown only after a page-view check.

### KVS (Confluence installation)
`run:cursor`, `run:lock` (TTL), `dedupe:revisit:<decisionId>`, `demo:state`.

## 5. Components (src/)
| Folder | Responsibility | Tested by |
|---|---|---|
| `domain/` | Types, tripwire evaluators (pure functions `evaluate(tripwire, observation) → state`), health FSM, history pruning, validation | Unit (Jest), no mocks needed |
| `adapters/jira.ts` | Issue fetch (batched via search/jql `key in (...)`), approximate-count, create/transition/comment, issue property read/write | Integration with mocked fetch |
| `adapters/confluence.ts` | Content property read/write (with version for optimistic concurrency), CQL search, permission check | Integration |
| `services/` | `DecisionService` (CRUD, respond), `EvaluationService` (plan, run batch, apply), `RevisitService` (dedupe), `DemoService` | Integration |
| `resolvers/` | Thin input validation → services | Integration |
| `rovo/` | Action handlers → services, formatted for LLM (facts only, links) | Integration |
| `frontend/` | UI Kit components per surface | Manual + UI test checklist |

## 6. Evaluation engine
1. Hourly trigger (Confluence install) → CQL `label = "tripwire-decision" and label != "tripwire-superseded"` as app, paged.
2. Planner groups tripwires: all issue keys → batched `search/jql` (`key in (...)`, 100 per call); each distinct JQL → one approximate-count call.
3. Work split into async-queue batches of ≤ 50 decisions so each consumer stays well under 900 s; cursor in KVS.
4. Evaluator (pure) computes new states; services write the content property **only when something changed** (version-checked; retry on 409).
5. State change → history entry, issue-property mirror update, Revisit item (dedupe key + check that `revisitIssueKey` is still open).
6. Errors per tripwire → `unknown` with message; whole-run failure logged without data.

"Check now" runs the same path for one decision synchronously (< 25 s).

## 7. API contracts (resolver names → input → output)
| Name | Input | Output |
|---|---|---|
| `decision.get` | `{pageId}` (from context) | `Decision \| null` + `canEdit` |
| `decision.save` | `{title, ownerId, decidedOn}` | `Decision` |
| `tripwire.preview` | `{kind, params}` | `{observed, wouldBe: state}` |
| `tripwire.save` / `tripwire.delete` | `{tripwire}` / `{id}` | `Decision` |
| `decision.checkNow` | — | `Decision` |
| `decision.respond` | `{action: reaffirm\|revise\|supersede, note, newLimits?, supersededBy?}` | `Decision` |
| `register.list` | `{health?, ownerId?, spaceKey?, cursor?}` | `{items, nextCursor}` |
| `issue.dependents` | from context issueKey | `{visible: DecisionSummary[], restrictedCount}` |
| `demo.load` / `demo.reset` | — | `{status, links}` |

Rovo actions: `list-at-risk-decisions` (GET), `explain-decision` (GET, input pageId or title), `decisions-for-issue` (GET, issueKey), `suggest-tripwires` (GET, pageId — returns candidate issues from the page's Jira links; user confirms in UI). MCP exposes the first three.

## 8. Permissions / scopes (draft, least privilege)
`read:jira-work`, `write:jira-work` (create Revisit item, issue properties), `read:confluence-content.all` or granular `read:page:confluence`, `read:content.property:confluence`, `write:content.property:confluence`, `search:confluence`, `read:confluence-content.permission` (page-view checks), `storage:app`. TWG scopes only if P2 is built. Exact granular names verified at build time with `forge lint`.

## 9. AuthN / AuthZ
Forge handles authentication. Reads for display use `asUser()` (Atlassian enforces access). App-level (`asApp`) only for: scheduled evaluation, writing properties after an authorised user action, creating the Revisit item. Resolvers re-check the caller can edit the page before writes. `accountId` always from context.

## 10. Error handling & logging
Typed `AppError {code, userMessage, retryable}`; resolvers return `{ok:false, error}`, UI shows `userMessage`. 429/5xx → exponential backoff (max 3) then `unknown`. Logs: structured, IDs only (decisionId, issue key, counts, durations), never page text, JQL values or user names; respects 100 lines/min.

## 11. Deployment
`development` (tunnel, demo site) → `staging` (clean second site test) → `production` (installation link for judges, created via Developer Console distribution). Node 24 runtime, arm64. Major-version approvals expected on scope changes.

## 12. Testing architecture
Jest + ts-jest for `domain/` and `services/` with in-memory fakes of the adapters; adapter tests with a mocked `requestJira`/`requestConfluence`; live smoke tests on demo site via `forge tunnel` scripted checklist; TEST_PLAN.md drives E2E. Coverage gate 90% on `domain/`.

## 13. Technology choices
| Choice | Why |
|---|---|
| TypeScript | Safer domain model; Forge supports TS natively |
| UI Kit (`@forge/react`) over Custom UI | Native Atlassian look, accessibility built-in, no bundle hosting, faster; Custom UI only if a chart needs it |
| Content/issue properties over Forge SQL | Cross-install, permission-aware, zero allowance risk |
| Async queue for evaluation | Keeps under 900 s, scales |
| No LLM | $0 rule; determinism is a feature ("evidence, not guesses") |
