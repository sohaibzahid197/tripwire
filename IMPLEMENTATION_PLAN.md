# Tripwire — Implementation Plan (everything remaining)

Written Sat 5 Dec 2026. Deadline **Tue 22 Dec 12:00 PT = Wed 23 Dec 01:00 PKT**. We submit **Sat 19 Dec**; 20–22 Dec is buffer only.
Rules for the whole plan: no card, no paid service; account the project Atlassian account; site one-atlas-huty; commits as sohaibzahid197 only.

---

## 1. Where we are
| Done | Evidence |
|---|---|
| Rules verified, idea chosen (Tripwire) | research/GATE1_REPORT.md |
| Free demo site, app registers/deploys/installs in Jira + Confluence | TECHNICAL_FEASIBILITY.md POC-1 |
| Hourly checks, Jira panel, Confluence macro, cross-product sharing via issue property + JQL index, Rovo agent | POC-2 |
| Requirements, PRD, architecture, design drafted | Gate 2 docs |

**Unproven (must be proven before building on it):** Confluence content property + CQL index; external MCP client; Teamwork Graph real query.

---

## 2. How we work (every day)
1. Start: `forge whoami` must show the project Atlassian account. Read PROGRESS.md.
2. Build one milestone → `npm test` → `forge lint` → deploy to development → test live on one-atlas-huty → record result in TEST_REPORT.md.
3. Commit at every green step (author sohaibzahid197, no AI attribution).
4. End: update PROGRESS.md (done / next / blockers). Anything failing goes to BUG_TRACKER.md with severity.
5. **Never** mark a test passed that wasn't run. **Never** keep a feature that breaks a P0 flow.

**Your part (Sohaib):** approvals at gates, logins/terms, recording the video voice-over, final Devpost submit. Everything else I do.

---

## 3. Milestones and definition of done

| M | Milestone | Done when |
|---|---|---|
| M0 | POC-3: content property + CQL + page permission check | CQL `tripwireHealth = "at_risk"` returns the test page as user; a restricted page is hidden from a second user |
| M1 | Clean project scaffold (TypeScript, Jest, lint, real manifest) | `npm test` green, `forge deploy` OK, old POC app removed from site |
| M2 | Domain core: 4 tripwire evaluators + health state machine + validation | ≥ 60 unit tests, ≥ 90% coverage on `domain/` |
| M3 | Storage: decision on page property, links on issue property | Save/read/update round-trip live, version conflict handled |
| M4 | Decision card (macro): create, add assumption with live preview, view | US1, US2 pass live |
| M5 | Engine: hourly + Check now, evidence, Revisit item (no duplicates) | US3 passes live, 2nd run creates nothing |
| M6 | Respond: Reaffirm / Revise / Supersede + history | US4 passes |
| M7 | Jira issue panel + glance | US5 passes incl. restricted-page case |
| M8 | Register page | US6 passes |
| M9 | Rovo agent + 4 actions | US7 passes; answers only visible decisions |
| M10 | Demo data loader + settings | US8: fresh site → working scenario < 2 min |
| M11 | P1: rovo:mcp + skill.md, page-changed tripwire, polish | MCP tool callable from Rovo Studio |
| FREEZE | Feature freeze end of Tue 15 Dec | Only bug fixes after |
| M12 | Full test pass, security review, performance (500 tripwires) | TEST_REPORT complete, 0 critical/high |
| M13 | Production deploy, installation link, clean install on second site | Judge instructions work end-to-end |
| M14 | Video, screenshots, Devpost text | You approve (Gate 5) |
| M15 | Submit | Submitted by Sat 19 Dec |

---

## 4. Day-by-day schedule

| Day | Date | Goal | Tasks | Deliverable | Hrs |
|---|---|---|---|---|---|
| 1 | Sat 5 | ✅ Research, POC-1, POC-2, Gate 2 docs | — | Done | — |
| 2 | Sun 6 | **Gate 2 approval + M0 + M1** | POC-3 (content property module, CQL, permission check with a 2nd test user*); create real app `tripwire` (new app ID); TS + Jest + ESLint; manifest with all modules stubbed; uninstall POC app | TECHNICAL_FEASIBILITY POC-3, scaffold | 6 |
| 3 | Mon 7 | **M2 domain core** | Types; evaluators; health FSM; validation (issue key, JQL length, dates); history pruning; tests first | `domain/` + tests | 6 |
| 4 | Tue 8 | **M3 storage** | Confluence + Jira adapters, property read/write with version retry, batching helpers; mocked adapter tests | `adapters/`, tests | 6 |
| 5 | Wed 9 | **M4 decision card** | Macro view + editor + Add-assumption modal with live preview; copy.ts; loading/empty/error states | Working macro on demo page | 7 |
| 6 | Thu 10 | **M5 engine** | Planner, async queue batches, Check now, evidence, issue-property mirror, Revisit item + dedupe | Live trip demo works | 7 |
| 7 | Fri 11 | **M6 respond + M7 Jira panel** | Respond modals, history list; issue panel + glance with restricted count | US4, US5 live | 7 |
| 8 | Sat 12 | **M8 register + M10 demo loader** | Global page table, filters, counts; demo project/pages creator + remover | US6, US8 live | 7 |
| 9 | Sun 13 | **M9 Rovo agent** | 4 actions over shared data; prompt tuned for evidence-only answers; test 10 questions | US7 live | 6 |
| 10 | Mon 14 | **M11 P1** | rovo:mcp + `skill.md`; page-changed tripwire; assumption-line visual polish | P1 features | 6 |
| 11 | Tue 15 | **Polish + FEATURE FREEZE 23:59** | Accessibility pass, copy pass, dark mode check, edge cases | Freeze tag `v0.9-freeze` | 6 |
| 12 | Wed 16 | **M12 QA** | Run full TEST_PLAN; performance test with 500 tripwires; SECURITY_REVIEW; `npm audit` | TEST_REPORT, BUG_TRACKER | 7 |
| 13 | Thu 17 | **Fix + M13 ship** | Fix critical/high; deploy production; installation link; install on a 2nd clean site and follow README as a judge would | Install link, README, judge guide | 6 |
| 14 | Fri 18 | **M14 video** | Reset demo data; record 3:45 demo (script in DEMO_SCRIPT.md); backup take; screenshots | YouTube (unlisted until submit) | 6 |
| 15 | Sat 19 | **Gate 5 + submit** | Devpost text, bonus write-up, links check; you review & submit | Submitted | 4 |
| 16–18 | 20–22 | Buffer | Only emergency fixes | — | — |

*A second test user is needed for permission tests. Free demo sites allow inviting users; I'll ask you before inviting anyone.

---

## 5. How each risky piece will be built
- **Shared data:** decision JSON in page property `tripwire-decision`; links in issue property `tripwire-links`; both indexed (CQL/JQL). If content-property CQL fails in M0 → fallback: index list kept in KVS of the Confluence install + Jira/Rovo read it through the issue property and page property directly (no search). Decided on Day 2, logged in DECISIONS.md.
- **Engine limits:** batches of ≤ 50 decisions per async event; issue fetch 100 keys per call; one count call per distinct JQL; cursor in KVS so a run can continue. Measured on Day 12.
- **No duplicate Revisit items:** dedupe key in KVS + check stored `revisitIssueKey` is still open before creating.
- **Permissions:** all listing via CQL/JQL as user; Jira panel shows details only after a page-view check.
- **Rovo truthfulness:** actions return facts + links only; prompt forbids guessing; test script of 10 questions incl. "what about a decision that doesn't exist?".
- **Judges' sites without Rovo:** everything except the agent works; README says so.

---

## 6. Testing plan (summary — full in TEST_PLAN.md, Day 11)
| Layer | Tool | What |
|---|---|---|
| Unit | Jest | Every evaluator boundary (equal to limit, cleared date, missing issue), FSM transitions, validation, pruning |
| Integration | Jest + mocked `requestJira/requestConfluence` | Adapters, services, dedupe, version conflicts, 429 back-off |
| Live | Demo site, scripted checklist | US1–US8, every button, empty/loading/error states |
| Security | Manual + `npm audit` | Scopes, restricted page with 2nd user, input validation, logs contain no content |
| Performance | Seed 500 tripwires | One full run < 900 s; Check now < 25 s |
| Install | Second clean site | Judge path from README only |
| Regression | Full Jest suite every commit; live smoke list after every deploy | — |

---

## 7. Demo & submission (Days 14–15)
- **Video (target 3:45):** hook (decision based on an epic date) → add tripwires → move the epic's date in Jira → Check now → decision turns At risk with evidence → Revisit item appears → Jira panel shows dependency → ask Rovo "which decisions are at risk and why?" → register overview → close line. No copyrighted music; fictional company.
- **Devpost:** name, tagline, problem, solution, how built (Forge modules list), Atlassian integrations, why it's new, impact, challenges, what's next, Agents bonus write-up, install link, judge instructions, YouTube link, GitHub repo (sohaibzahid197, public at submit).
- You press Submit.

---

## 8. Cut list (if we fall behind, cut in this order)
1. Teamwork Graph (P2) — already optional.
2. Weekly digest (P2).
3. Page-changed tripwire (P1).
4. MCP + skill.md (P1) — Agents bonus still stands.
5. Issue glance (keep panel).
6. Register filters (keep list + counts).
**Never cut:** decision card, 4 tripwire types, engine + evidence + Revisit item, Jira panel, Rovo agent, demo loader, tests, video.

---

## 9. Risks and responses
| Risk | Trigger | Response |
|---|---|---|
| Content-property CQL doesn't work | M0 fails | Use fallback (§5) same day |
| Forge asks for a card | Any prompt | Stop immediately, tell you |
| Demo site breaks | Site errors | `forge site provision` can't make a 2nd (1 per developer) → use staging env on same site; keep demo reset script |
| Behind schedule | Milestone > 1 day late | Apply cut list |
| Disk full (13 GB free) | < 5 GB | You free space before Day 14 (video) |
| UI Kit can't draw the assumption line | Day 5 | Use ProgressBar + text, or Custom UI for that one component |

---

## 10. What I need from you
- **Now:** approve Gate 2 + this plan (Gate 4).
- **Day 2:** OK to invite a second test user to the demo site (any second email you own).
- **Day 13:** approve production deploy + installation link.
- **Day 14:** 30 minutes to record voice-over (or approve text-captions only).
- **Day 15:** review Devpost text and submit.
- **Before Day 14:** free ~20 GB disk.
