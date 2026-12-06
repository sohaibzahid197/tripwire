# Technical Feasibility — Tripwire

## POC-1 — Account, site, cross-product install (5 Dec 2026)

| Step | Expected | Actual | Evidence | Result |
|---|---|---|---|---|
| Forge login as project account | the project Atlassian account | `forge whoami` → Sohaib Zahid (the project Atlassian account) | CLI output | PASS |
| Free demo site, no card | Site created without billing | `one-atlas-huty.atlassian.net`, active, expires 2027-03-05 | `forge site provision` | PASS |
| Register app, no card | Registered after terms only | `tripwire-poc1` registered in space `sohaib-dev`; terms accepted by Sohaib; no card prompt | Terminal | PASS |
| Lint + deploy (dev) | Deploys | Deployed v2.0.0; "eligible for the Runs on Atlassian program" | `forge deploy` | PASS |
| Install in Jira and Confluence (one app) | Both installs | Installation IDs b1ac79da… (Jira), 30ed3140… (Confluence), Up-to-date | `forge install list` | PASS |
| Manual JQL count via Jira issue panel (MSD-1) | Count stored + shown | `2026-12-05T15:58:07Z · manual:tw-poc-panel · count=48234` | Chrome screenshot | PASS |
| Hourly scheduled trigger writes to KVS | `tripwire-poc run` log line | `15:55:24Z scheduled count=48234` in `forge logs` | CLI log | PASS |
| Confluence macro renders + reads KVS | Macro on a page shows runs | Inserted via `/Tripwire` on page "Tripwire POC test page" (EO space); shows the scheduled run | Chrome screenshot | PASS |
| Confluence-installed function calls Jira API | Count returned | Scheduled run (Confluence install) got 48,234 from Jira | Same | PASS |

## Key finding — storage is per product installation

The Jira panel showed only its own manual run; the Confluence macro showed only the scheduled run. Forge KVS is **separate for the Jira installation and the Confluence installation**, even on the same site and app.
**Design consequence (for Gate 2):** one installation must own the decision store. Options: (a) store decisions in Confluence (KVS of the Confluence install, or Confluence content properties) and have the Jira panel read them through `requestConfluence`; (b) store tripwire links as Jira issue entity properties so the Jira side can find dependent decisions via JQL. Recommendation: Confluence install owns decisions + evaluation; dependency links mirrored as Jira issue properties. To verify in POC-2.

## Site facts
Demo site has 25 Jira spaces (software, business, JSM, Product Discovery) and Confluence spaces with sample data — good demo material; Rovo ("Ask Rovo") visible in the top bar.

App: `experiments/poc1` — macro + Jira issue panel + hourly `scheduledTrigger`, scopes `read:jira-work`, `storage:app`.
Cost observed: $0, no card requested at any step.

## POC-2 — Shared store, Rovo, MCP, Teamwork Graph (5 Dec 2026)

App v3.x (`experiments/poc1`), scopes added: `write:jira-work`, `read:graph:user:atlassian`. Deploy needed `--approve MAJOR_VERSION_RULE` (scope change = major version; own dev app only).

| Test | Expected | Actual | Result |
|---|---|---|---|
| Confluence install writes Jira issue property `tripwire-links` on MSD-1 | 200 | `{"ok":true,"issueKey":"MSD-1","decision":{"id":"dec-1",…}}` | PASS |
| JQL finds issues linked to decisions | MSD-1 | First try `[]` (raw `issue.property[...]` not searchable). After adding `jira:entityProperty` index with alias `tripwireDecision`: `tripwireDecision is not EMPTY` → `["MSD-1"]` | PASS (needs index module) |
| Jira issue panel reads the decision written from Confluence | Shows dec-1 | Panel text: `Issue MSD-1 link: {"decisions":[{"id":"dec-1","title":"Launch in Q2",…}]}` | PASS |
| Rovo agent (`rovo:agent` + `action` GET) in Jira Rovo chat | Calls action, quotes real data | "@Tripwire POC" answered: time 2026-12-05T15:58:07Z, source manual:tw-poc-panel, count 48,234, linked issue MSD-1 | PASS |
| `rovo:mcp` module with `app.rovo` metadata | Deploys | Deployed; a second "Tripwire POC" entry appears in Rovo's @ list. External MCP client (mcp.atlassian.com/forge/<appId>) not tested — needs admin toggle in Atlassian Administration | PARTIAL |
| Teamwork Graph API (`api.asUser().requestTeamworkGraph`) | Reachable | `query tripwire_probe { __typename }` → 200 `{"data":{"__typename":"Query"}}`. Operation name must match `[company]_[operation]`. Real queries need persisted Cypher (not yet tried) | PARTIAL |

### Decisions from POC-2
1. **Storage design confirmed:** Confluence install owns decisions + evaluation (KVS). Each dependency is mirrored as a Jira issue entity property, indexed with `jira:entityProperty` so JQL (`tripwireDecision = dec-1`) and the Jira panel can see it. No external store needed.
2. **Rovo agent works on the free demo site** at no cost to us. Agents bonus is realistic.
3. **Note:** Rovo agent invoked from Jira reads the *Jira* install's KVS. Production actions must read decisions via the shared path (Confluence API / issue properties), not local KVS.
4. MCP and TWG are reachable; full tests (external MCP client, persisted Cypher query) go into the build phase as P1.

Cost observed: $0. No card requested.

## POC-3 — Finding decisions with Confluence search (5 Dec 2026)

| Test | Expected | Actual | Result |
|---|---|---|---|
| Write page content property `tripwire_decision` (v2 API, asApp) | 200 | 200, version 1; read back value intact | PASS (needs `write:page:confluence` per `forge lint`) |
| CQL on indexed alias `tripwire_health = "at_risk"` (`confluence:contentProperty` module) | Page found | 400 "No field exists with the name: 'tripwire_health'" — still failing ~10 min after deploy; `content.property[...]` syntax also 400 | **FAIL** |
| Labels `tripwire-decision` + `tripwire-at-risk` on the page, CQL `label = "..."` as user | Page found | Empty at +4 s, found at ~+60 s (search index lag) | PASS |

### Decision (D8)
- **Discovery & health filtering = Confluence labels** (`tripwire-decision`, plus exactly one of `tripwire-healthy` / `tripwire-at-risk` / `tripwire-needs-review` / `tripwire-superseded`). CQL by label runs as the user → permission filtering by Atlassian.
- **Data = page content property `tripwire_decision`** (read per page; ≤ 32 KB).
- Search lag ~1 min is acceptable: the decision card and Jira panel read properties directly (no search); only the register uses CQL. UI note: "New decisions appear in the register within a minute."
- `confluence:contentProperty` index dropped from P0; retried once more during build (might be dev-env propagation). If it starts working, it's an optimisation only.
