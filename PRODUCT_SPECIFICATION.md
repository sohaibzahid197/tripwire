# Tripwire — Product Specification (PRD)

Gate 2 draft, 5 Dec 2026. Requirement IDs refer to REQUIREMENTS.md.

## 1. What it does
Tripwire turns a Confluence decision into a monitored commitment. Each decision lists the assumptions it depends on; each assumption has a measurable tripwire on Jira data or a date. Tripwire checks them every hour, records evidence, flags the decision, and opens a Jira work item for the owner when reality diverges.

## 2. Surfaces
| Surface | Module | Who | Purpose |
|---|---|---|---|
| Decision card | Confluence `macro` (UI Kit) | Owners, readers | Create/edit decision + tripwires, see health, respond |
| Decision register | Confluence `confluence:globalPage` | Everyone, PMO | Overview, filters |
| Dependent decisions | `jira:issuePanel` + issue glance/badge | Anyone on an issue | See which decisions rely on this issue |
| Settings | `confluence:globalSettings` | Admins | Check interval info, Load demo data, reset demo |
| Agent | `rovo:agent` + `action`s | Everyone | Ask about decision health |
| MCP | `rovo:mcp` (P1) | External agents | Same read actions as tools |
| Engine | `scheduledTrigger` (hourly) + async queue | System | Evaluation |

## 3. Main workflows
1. **Create** — Insert macro → form (title, owner, date) → Save → card shows Healthy.
2. **Add tripwire** — "Add assumption" → statement text → type → parameters (issue key / JQL / limit) → live preview of current value → Save → baseline stored, issue property written.
3. **Evaluate** — Hourly: load active tripwires → group by issue/JQL → fetch → compare → on state change write evidence; update health; create/update Revisit item.
4. **Respond** — On At risk: Reaffirm (note + optional new limit) / Revise / Supersede (link to new decision page).
5. **Inspect from Jira** — Issue panel lists dependent decisions with health and links.
6. **Overview** — Register with filters and counts.
7. **Ask** — Rovo agent.
8. **Demo setup** — Settings → Load demo data.

## 4. Feature list
| Feature | Req | P |
|---|---|---|
| Decision CRUD in macro | FR1 | P0 |
| Tripwire types: Issue date, Issue status, JQL count, Review date | FR2, FR3 | P0 |
| Hourly + Check now evaluation | FR4 | P0 |
| Evidence log & decision history | FR5, FR8 | P0 |
| Health model | FR6 | P0 |
| Revisit Jira item (deduplicated) | FR7 | P0 |
| Jira issue panel | FR9 | P0 |
| Register page | FR10 | P0 |
| Rovo agent + 4 actions | FR11 | P0 |
| Demo data loader | FR13 | P0 |
| rovo:mcp + skill.md | FR12 | P1 |
| Page-changed tripwire | FR14 | P1 |
| Health sparkline (history over time) in register | — | P1 |
| Teamwork Graph team suggestion | FR15 | P2 |
| Weekly digest | FR16 | P2 |

## 5. Tripwire semantics
| Type | Parameters | OK when | Tripped when | Unknown when |
|---|---|---|---|---|
| Issue date | issueKey, field (due date / target end), limit date | value ≤ limit | value > limit or value cleared | issue missing / no access |
| Issue status | issueKey, bad statuses/resolutions (e.g. Won't Do, Cancelled) | status not in set | status in set | missing |
| JQL count | jql, operator (> ≥ < ≤), threshold | comparison false | comparison true | JQL error |
| Review date | date | today < date | today ≥ date → health **Needs review** (not At risk) | — |

- **Unknown** never trips; it shows a warning and is listed on the register ("2 tripwires can't be checked").
- Hysteresis: a tripped tripwire stays tripped until a human acts (Reaffirm/Revise), even if data flips back; evidence records the flip.

## 6. Health model
Healthy → (any tripwire Tripped) → **At risk** → Reaffirmed → Healthy  
Healthy → (review date passed) → **Needs review** → Reaffirmed → Healthy  
Any → **Superseded** (terminal, links to new page). At risk wins over Needs review.

## 7. Permissions
- Create/edit decision & tripwires: users who can edit the Confluence page.
- Respond (Reaffirm/Revise/Supersede): owner or page editors.
- View: users who can view the page. Register and Rovo filter by a per-request page-view check (`asUser` content permission check), batched.
- Jira panel: shows decision title only if the viewer can view the page; otherwise "restricted decision".
- Evaluation runs as app; issue values shown in evidence only to users who can view that issue (checked on render).
- Settings/demo loader: Confluence admins only.

## 8. Outputs
Health badge; per-tripwire current value vs. limit; evidence timeline; Jira Revisit item (summary, description with evidence, links, assignee); issue property `tripwire-links`; Rovo answers with links.

## 9. States
| State | Behaviour |
|---|---|
| Loading | Skeleton rows, not spinners; macro reserves height |
| Empty (macro) | "No decision yet" + form |
| Empty (tripwires) | "Add the first assumption this decision depends on" + example |
| Empty (register) | Explanation + "Load demo data" for admins |
| Empty (Jira panel) | Panel hidden when no dependents (only shown via glance count) |
| Error: Jira unreachable / 5xx | Tripwire state **Unknown**, retry next run, banner "Last check failed at …" |
| Error: no permission | "You don't have access to MSD-12" |
| Error: rate limited (429) | Back off with `Retry-After`; remaining items roll to next run |
| Error: invalid JQL | Inline at save; at runtime → Unknown + message |

## 10. Accessibility
Atlassian Design System via UI Kit components; health always text + icon + colour; keyboard order matches visual; all inputs labelled; contrast AA; no motion needed to understand state.

## 11. Data retention & privacy
- Stored: decision metadata, tripwire config, last values, evidence (max 200 entries/decision, oldest pruned), history.
- No personal data beyond Atlassian account IDs (no names/emails stored; names resolved at render).
- Uninstall: Forge deletes app storage; issue properties remain on issues (documented; "Remove all links" in settings, P1).
- No data leaves Atlassian; no egress.

## 12. Security requirements
Least-privilege scopes (ARCHITECTURE.md §8); validate all resolver inputs (issue key regex, JQL length ≤ 2000, dates ISO); never trust `accountId` from payload — use context; escape all user text; no secrets.

## 13. P0 definition of done
All P0 rows above implemented, US1–US8 acceptance criteria passing on the demo site, unit + integration tests green, clean install on a second site.
