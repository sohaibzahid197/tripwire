# Codegeist 2026 — Gate 1 Research & Planning Report

Prepared 5 Dec 2026. Planning only: no application code has been written.
Evidence tags: **VERIFIED** (read on an official page today), **PARTIAL**, **UNVERIFIED**, **NOT SUPPORTED**.

---

## 1. Executive verdict

- **Recommended product: TRIPWIRE — decisions that warn you when they stop being true.**
  A Forge app for Confluence + Jira. Every decision page records the assumptions it rests on, and each assumption gets a *tripwire*: a measurable condition on live Jira data (an epic's due date slips, open P1 bugs pass 20, a dependency issue is closed as Won't Do, 90 days pass). A scheduled Forge job checks every tripwire. When one trips, the decision is flagged *At risk*, the evidence is snapshotted, and a "Revisit decision" Jira work item goes to the decision owner. Inside any Jira issue a panel shows *which decisions depend on this issue*.
- **Why not Obligo** (your November idea, scaffold already deployed): the Marketplace already has at least five contract/renewal apps (Vendor & Contract Management, Appvibe, Pact, Cadence, License Manager). Good idea, crowded field, weak innovation score.
- **Cost: $0 is achievable but not guaranteed** — see the billing risk in §12. The core engine is deterministic (no paid LLM). Rovo runs on the customer's Rovo credits; the free demo site includes Rovo.
- **GO, conditional on the Day 1 experiment (§20)** passing.

## 2. Competition analysis (VERIFIED, official rules page, read 5 Dec 2026)

| Item | Fact |
|---|---|
| Deadline | **Tue 22 Dec 2026, 12:00 pm PT** = Wed 23 Dec, 1:00 am Pakistan time. ~17.5 days from today. |
| Judging | 5 Jan – 3 Feb 2027. Winners ~15 Feb 2027. |
| Must build | A Forge app integrating ≥1 of Jira, Confluence, JSM, Bitbucket, Teamwork Graph, Rovo. |
| Categories | Software Teams · Business Teams · Specialized Industries. Sponsor may reassign. |
| Grand prizes | Per category: $15,000 (+2 Team '27 tickets) / $8,000 / $5,000. |
| Bonus prizes | 6 × $1,500 each: **Best Agents** (rovo:agent / agentConnector / reusable rovo:skill or rovo:action), **Best Atlassian MCP** (rovo:mcp, optionally with open-source skill.md), **Best Teamwork Graph** (write into or read from TWG API), **Best Marketplace published** (listing or review-ticket link). |
| Prize stacking | One grand prize **+ one** bonus prize max per submission. |
| Stage 1 | Pass/fail: fits theme, uses the required APIs. |
| Stage 2 criteria | Five, **equally weighted**: Technological Implementation ("not a shallow wrapper or a single hardcoded demo path"), Design ("complete, coherent product"), Potential Impact ("specific case… real audience"), Innovation, Presentation. Tie-break order = that list. |
| Submission | Public YouTube video < 5 min showing it working; **installation link** (Forge distribution); full judge setup instructions; text description; explanation of how it meets the tech requirement; category + bonus write-up. English. |
| New vs existing | New, or existing but rebuilt in Forge after 27 Oct 2026. Our app is new. |
| AI-generated code | Not mentioned. Rules allow contracted technical help if the work is "the Entrant's ideas and creativity" and solely owned. Claude-written code is fine on that reading. |
| Third parties | Must be authorized under their terms. Open source allowed if we build on top of it. |
| Video | No third-party trademarks or copyrighted music without permission. |
| Eligibility | Individuals of age of majority; Pakistan is not on the excluded list. |

Note: your old plan listed Codegeist 2025 winners (Secure Notes, Frank., FleetOps…). Today's search shows the 2025 podium blog naming EpicStory, PitstopX, Rovo Autonomous Team Orchestrator and DevOps Commander. **UNVERIFIED either way** — I didn't open the blog; not important for the decision.

Judging reality check: judges *install and test the app*. A working install on a fresh site and a seeded demo matter more than feature count.

## 3. Atlassian ecosystem opportunities

| Capability | What it does | Status | Cost to us | Dev-site | Evidence |
|---|---|---|---|---|---|
| Forge functions, UI Kit, Custom UI | Hosted compute + UI in Jira/Confluence | GA | Free allowance 200,000 GB-s/month per app | Yes | VERIFIED |
| Scheduled trigger | Cron-like job, up to 900 s | GA | Within allowance | Yes | VERIFIED (limits page) |
| Forge KVS / Custom Entities | App storage | GA | 0.1 GB read + 0.1 GB write free/month | Yes | VERIFIED |
| Forge SQL | Relational storage | GA | 1 hr compute + 100k requests free | Yes | VERIFIED (allowance only) |
| `requestJira` / `requestConfluence` | REST APIs as user or app | GA | Free; not counted as egress | Yes | VERIFIED |
| `rovo:agent` + `action` | Agent in Rovo chat, actions run Forge functions | Not labelled; action page mentions EAP | Rovo credits billed to **customer org**, compute to us | Demo site includes Rovo | PARTIAL |
| `rovo:mcp` | Exposes ≤50 actions as MCP tools to Rovo Studio and external MCP clients | **Preview** | Forge compute only | External access needs admin toggle per install | VERIFIED. From **5 Jan 2027** needs `app.rovo` metadata — add it now. |
| Teamwork Graph API | GraphQL/Cypher read across Jira, Confluence, users | **Preview**; raw Cypher not available to new apps | Not stated | Not stated | PARTIAL — must test |
| Forge LLMs (`@forge/llm`) | Atlassian-hosted Claude | Not labelled | **No free allowance**; Haiku ≈ $0.50/$2.50 per 1M tokens | — | VERIFIED — **we will not use it** |
| Demo dev site (`forge site provision`) | Enterprise Jira, Confluence, JSM, **Rovo**; 90 days | — | Free | — | VERIFIED |
| Marketplace listing | Free to list a free app | — | Free | — | UNVERIFIED (requires vendor setup) |

Runtime limits that shape the design (VERIFIED): 55 s per action/web trigger, 25 s per UI invocation, 900 s for scheduled/async jobs, 512 MB default memory, 5 MB payloads, 100 log lines/runtime-minute.

## 4. SignalForge evaluation

"Cross-organizational intelligence" — aggregate signals across teams to spot emerging risks. Problems: no crisp user, no crisp action, the output is a dashboard (the prompt says avoid generic dashboards), and "intelligence" implies an LLM we can't afford. Its best kernel — *watch live Atlassian data for signals that matter to a specific choice* — lives on inside Tripwire with a defined user and action. **Score 58/100. Rejected as a standalone.**

## 5. Ideas (12, genuinely different)

1. **Tripwire** — decision assumptions monitored against live Jira data (described above).
2. **Obligo** — contract obligations from Confluence → Jira tasks (your November idea).
3. **SignalForge** — cross-team signal intelligence.
4. **Promise Ledger** — finds commitments in meeting notes/comments ("I'll send X by Friday"), tracks them to done.
5. **Plainwise** — accessibility & plain-language linting for Confluence (EU Accessibility Act angle).
6. **CAPA Loop** — corrective/preventive action workflow for ISO 9001 manufacturers in JSM.
7. **Policy Pulse** — policy attestations: staff acknowledge Confluence policies, auditors get evidence.
8. **Grant Steward** — nonprofit grant deliverables and reporting deadlines across Jira/Confluence.
9. **Shiftline** — clinical/ops handoff checklists for healthcare teams in JSM.
10. **Carbon Ledger** — estimate cloud/travel emissions from Jira work items for sustainability reporting.
11. **Load Balancer** — collaboration overload detector (too many projects/meetings per person via TWG).
12. **Voice of Customer Loop** — tie JSM tickets to roadmap issues and notify customers when shipped.

## 6. Competitor research (Marketplace searches, 5 Dec 2026)

| Idea | What exists | Gap |
|---|---|---|
| Tripwire | Decision Log for Confluence, Simple Decision Log for Jira, Decision Register for Jira, Teamcision (unsupported), Agile Decider (archived). **None flags decisions whose assumptions stopped holding.** Outside Atlassian, guides describe hand-wiring Jira + Datadog + spreadsheets to do it. | **Clear gap.** Logs record decisions; nothing *watches* them. |
| Obligo | Vendor & Contract Mgmt, Appvibe (free), Pact, Cadence, License Manager | Small: Confluence extraction only |
| Plainwise | WCAG & ADA Checker, Clarable, Accessibility for Confluence (ClearWren), AccessLens, Unstoppable | Crowded |
| CAPA Loop | Clearlane CAPA (free ≤10 users), Quality Events for Jira, Qity | Crowded |
| Policy Pulse | Read-confirmation apps exist (e.g. Comala) | UNVERIFIED but likely crowded |
| Promise Ledger | Confluence action items + Jira | Partial gap; detecting promises reliably needs an LLM |
| VoC Loop | Many feedback/roadmap apps | Crowded |

Sources: [Decision Log for Confluence](https://marketplace.atlassian.com/apps/2435494237/decision-log-for-confluence), [Simple Decision Log](https://marketplace.atlassian.com/apps/1962325789/simple-decision-log-for-jira), [Decision Register for Jira](https://marketplace.atlassian.com/apps/2445040497/decision-register-for-jira), [Teamcision](https://marketplace.atlassian.com/apps/1227148/teamcision-decision-making), [revisit-trigger guide](https://us.fitgap.com/stack-guides/choosing-no-action-safely-with-documented-rationale-and-monitored-revisit-triggers), [Vendor Contract Mgmt](https://marketplace.atlassian.com/apps/139435857/vendor-contract-management), [Appvibe](https://marketplace.atlassian.com/apps/1236504/appvibe-contract-management), [Pact](https://marketplace.atlassian.com/apps/1221110/pact-contract-management), [Cadence](https://community.atlassian.com/forums/App-Central-articles/Introducing-Cadence-track-SaaS-renewals-and-wasted-seats-inside/ba-p/3268107), [Clarable](https://marketplace.atlassian.com/apps/2203523728/clarable-accessibility-checker), [Clearlane CAPA](https://marketplace.atlassian.com/apps/2309772703/capa-nonconformance-for-jira-by-clearlane), [Quality Events](https://marketplace.atlassian.com/apps/3669831043/quality-events-for-jira).

## 7. Scoring (out of 100)

| Idea | Innov /20 | Tech /20 | Impact /20 | Design /10 | Present /10 | Solo /10 | Bonus /10 | **Total** |
|---|---|---|---|---|---|---|---|---|
| **Tripwire** | 17 | 17 | 15 | 8 | 9 | 8 | 9 | **83** |
| Obligo | 10 | 14 | 16 | 7 | 8 | 6 | 8 | 69 |
| Promise Ledger | 14 | 12 | 13 | 7 | 7 | 5 | 7 | 65 |
| Grant Steward | 12 | 11 | 13 | 6 | 7 | 8 | 6 | 63 |
| Load Balancer | 13 | 13 | 11 | 7 | 6 | 6 | 7 | 63 |
| VoC Loop | 8 | 13 | 13 | 7 | 7 | 7 | 7 | 62 |
| Shiftline | 11 | 10 | 15 | 6 | 7 | 6 | 5 | 60 |
| Policy Pulse | 7 | 11 | 13 | 7 | 6 | 9 | 6 | 59 |
| SignalForge | 11 | 12 | 10 | 6 | 6 | 6 | 7 | 58 |
| Carbon Ledger | 13 | 9 | 11 | 6 | 7 | 5 | 5 | 56 |
| CAPA Loop | 6 | 12 | 14 | 6 | 6 | 6 | 5 | 55 |
| Plainwise | 6 | 13 | 12 | 7 | 6 | 8 | 3 | 55 |

Obligo's lower solo score: reliable clause extraction without an LLM is hard; with Forge LLM it costs money.

## 8. Final recommendation — Tripwire

- **Why this:** Teams make decisions on assumptions ("we launch in March *because* the payments epic ships in Feb"; "we skip the audit *because* P1 bugs are under 10"). The assumptions quietly break; the decision doesn't get revisited until it's expensive. Everyone has felt this.
- **Why now:** decision logs are common, AI agents now act on those docs, and stale decisions mislead agents as much as people. The Codegeist theme is literally *"Build with context. Ship with confidence."*
- **Why Atlassian:** the decision lives in Confluence and the evidence lives in Jira. Only an app sitting on both can connect them. Without Atlassian it's a spreadsheet.
- **Why judges care:** one sentence demo — "this decision just told us it's no longer true." Memorable, visual, real.
- **Innovation:** moves decisions from *records* to *monitored contracts with reality*. No Marketplace competitor does it (§6).
- **Better than alternatives:** decision logs need someone to remember to review; Jira automation can't relate a JQL result to a Confluence decision with owners and history.
- **Solo-feasible:** deterministic rule engine + scheduled trigger + three UI surfaces. No ML.
- **Best bonus:** **Best Agents** (Rovo agent + reusable actions). MCP is a cheap second (same actions, `rovo:mcp`). We can win only one bonus; Agents has the clearest fit.
- **Minimum impressive version:** create decision with 2 tripwires → change a Jira issue → run check → decision turns red, evidence shown, Jira "Revisit" item created → Jira issue panel shows the dependency → Rovo answers "what decisions are at risk?"
- **Commercial value:** PMO, product ops, architecture review boards, finance planning. Seat-priced Marketplace app.

## 9. Product requirements (summary — full PRD at Gate 2)

**Vision:** No team keeps acting on a decision whose reasons have quietly expired.
**Personas (assumptions — please confirm):** (1) *Priya, product lead* — owns roadmap decisions. (2) *Marco, engineering manager* — owns ADR-style decisions. (3) *Dana, PMO / ops* — wants a health view across teams.

**P0 functional requirements**
- F1 Create a decision (title, owner, date, status, rationale, linked Confluence page) via a Confluence macro.
- F2 Add assumptions; each gets a tripwire of type: **JQL count** (op, threshold), **issue field** (due date after X / status in Y / resolution = Won't Do), **time** (review by date). P1: Confluence page changed.
- F3 Scheduled evaluation (hourly) + manual "Check now"; results stored with timestamp, query and observed value (evidence).
- F4 Status model: Healthy → At risk (any tripwire tripped) → Revisited (owner reaffirms / supersedes). Never auto-invalidates.
- F5 On trip: create one Jira "Revisit decision" work item (deduplicated), assign owner, link page.
- F6 Jira issue panel: decisions that reference this issue and their state.
- F7 Decision register (Confluence global page): filter by status, owner, space; sorted by risk.
- F8 Rovo agent + actions: list at-risk decisions, explain why with evidence, list decisions depending on an issue, propose tripwires for a decision (agent suggests; user confirms in UI).
- F9 Permission-aware: users see only decisions on pages they can view (`asUser` check).

**Non-functional:** each evaluation run < 900 s for 500 tripwires; UI resolver calls < 25 s; WCAG AA; no secrets in client; no data leaves Atlassian ("Runs on Atlassian" eligible).
**Out of scope:** NLP auto-extraction of assumptions, Bitbucket, Slack/email, metrics from outside Atlassian, multi-site, billing.
**Success metrics (demo-level):** time-to-detect a broken assumption (from never → ≤1 hour); 100% of trips produce evidence + one Jira item.
**Open questions for you:** see the end of this report.

## 10. Architecture & feasibility

```
Confluence macro (UI Kit) ─┐                ┌─ Jira issue panel (UI Kit)
Confluence global page ────┼─ resolvers ────┤
Rovo agent → actions ──────┤  (Forge fn)    └─ rovo:mcp (same actions)
                           ▼
                 Domain core (pure TS: tripwire evaluator, status machine)
                           ▼
       Forge KVS custom entities: decisions, assumptions, checks, links
                           ▲
 Scheduled trigger (hourly, ≤900 s) → requestJira (JQL search, issue GET) → evaluate → create Jira item
```

- **Language/tooling:** TypeScript, UI Kit (`@forge/react`) for native look and fewer bundles; Jest for the pure core with a mocked Jira client; `forge tunnel` for live dev.
- **Storage:** KVS custom entities with indexes (owner, status, issueKey). Chosen over Forge SQL to stay well inside the free allowance.
- **Permissions (least privilege, draft):** `read:jira-work`, `write:jira-work`, `read:confluence-content.summary`, `read:page:confluence`, `storage:app`. TWG scopes only if the POC passes.
- **Auth model:** UI and Rovo calls run as the user; scheduled checks run as app, but results are only *shown* after an `asUser` page-view check.
- **Teamwork Graph:** stretch (P1) — read owner ↔ issue ↔ page relations to suggest dependencies. Preview; may be unavailable. Product does not depend on it.
- **Feasibility status:** every P0 piece uses GA Forge features. Riskiest: Rovo action on demo site, cross-product (Jira+Confluence) single app install, billing setup.

## 11. Lifecycle (requirements → testing)

| Phase | Output | Gate |
|---|---|---|
| 1 Requirements | REQUIREMENTS.md: personas, stories, acceptance criteria | Gate 2 |
| 2 PRD | PRODUCT_SPECIFICATION.md with P0/P1/P2, states, errors, permissions | Gate 2 |
| 3 POC | TECHNICAL_FEASIBILITY.md: 5 experiments with evidence | Gate 3 |
| 4 Architecture | ARCHITECTURE.md, data model, action contracts | Gate 2 |
| 5 Design | DESIGN_SPECIFICATION.md: screen-by-screen, Atlassian Design System tokens | Gate 2 |
| 6–7 Setup/foundation | Repo, TS, lint, Jest, README | Gate 4 |
| 8–10 Build | P0 features, integrations, Rovo/MCP | — |
| 11–12 Test/fix | TEST_PLAN, TEST_REPORT, BUG_TRACKER, SECURITY_REVIEW | Gate 5 |
| 13–15 Ship | Docs, video, Devpost draft | Gate 5 (you submit) |

All 15 tracking documents from your brief will be created at Gate 4 inside the project folder.

## 12. Zero-budget strategy

- Deterministic evaluator; **no Forge LLM, no paid API, no external hosting**.
- Rovo intelligence runs on the site's Rovo credits (demo site includes Rovo; judges' sites use their own).
- Free demo dev site via `forge site provision` (90 days — covers judging to 3 Feb if provisioned after ~5 Nov; **provision on/after Dec 5 lasts to ~Mar 5**).
- Free Forge allowance: an hourly job over ~50 demo tripwires is a tiny fraction of 200,000 GB-s.
- **HARD RULE (from Sohaib, 5 Dec):** nothing in this project may require a card or billing details. If Forge requires one, the project stops; no card is ever added.
- **Docs, re-read 5 Dec:** "Can I keep using Forge for free? Yes, if your app remains within the monthly free usage allowance" — but the same FAQ says "you'll need to provide billing details to continue using Forge." Contradictory. **Evidence (5 Dec):** Sohaib confirms no card was ever added, yet the Obligo app deployed to development on 9 Nov 2026, 10 months after billing began. So Forge deploys currently work with no card (PARTIALLY VERIFIED). Day 1 experiment re-confirms with a fresh deploy + install; any card prompt = stop.
- **⚠ Billing risk (VERIFIED wording):** Forge pricing FAQ says developers *"need to provide billing details to continue using Forge"* and that dev usage is metered. If the console demands a card, **I stop and you decide.** Usage would stay far below the free allowance, so expected charge is $0, but a card on file is not zero-risk. Your existing Obligo deploy suggests the account works today; we'll check the Developer Console "Usage and charges" page on Day 1.

## 13. Project location

- `Sohaibs` found at **`/Users/sheharbano/Desktop/Sohaibs`** (it lives on the Desktop; there is no `~/Sohaibs`). I treat this folder as the required root.
- It already contains **`Hackthons/codegeist/`** with your November `CODEGEIST_PLAN.md` and an `obligo/` Forge scaffold (one commit, deployed to development, app ID `…6430e578`).
- To avoid "multiple competing project folders", I propose: **`/Users/sheharbano/Desktop/Sohaibs/Hackthons/codegeist/tripwire/`** as the new project root, its own Git repo, with `obligo/` left untouched. This report sits in `Hackthons/codegeist/research/`.
- **Disk: only 13 GiB free of 460 GiB (97% full).** Forge + node_modules needs ~1–2 GB; video recording/editing needs more. Please free 20+ GB before Day 14.

## 14. Schedule (17.5 days; you submit by Day 15, Sat 19 Dec)

| Day | Date | Objective | Deliverables | Hrs | Done when |
|---|---|---|---|---|---|
| 1 | Sat 5 Dec | Gate 1 approval; POC-1 (billing, demo site, cross-product install) | Feasibility notes | 4 | App installs in Jira + Confluence on demo site |
| 2 | Sun 6 | POC-2..5 (scheduled JQL, issue panel, Rovo action, rovo:mcp, TWG probe) | TECHNICAL_FEASIBILITY.md | 6 | Each POC has evidence; **Gate 3** |
| 3 | Mon 7 | Requirements, PRD, architecture, design spec | 4 docs | 6 | **Gate 2** approved |
| 4 | Tue 8 | Foundation: repo, TS, lint, Jest, domain types | Scaffold builds, tests run | 5 | **Gate 4** approved |
| 5 | Wed 9 | Tripwire evaluator core + unit tests | 30+ unit tests green | 6 | All tripwire types evaluate on fixtures |
| 6 | Thu 10 | Storage layer + decision CRUD resolvers | Integration tests (mock) | 6 | CRUD round-trip on tunnel |
| 7 | Fri 11 | Confluence macro UI (create/edit decision + assumptions) | Working macro | 6 | Create decision on live page |
| 8 | Sat 12 | Scheduled trigger + evidence + Jira Revisit item | Live trip demo | 6 | Changing Jira issue trips decision |
| 9 | Sun 13 | Jira issue panel + register global page | 2 screens | 6 | Both show live data with permissions |
| 10 | Mon 14 | Rovo agent + 4 actions + rovo:mcp | Agent answers in Rovo chat | 6 | Acceptance criteria F8 pass |
| 11 | Tue 15 | P1 (TWG or page-changed tripwire), polish, empty/error states | — | 6 | **Feature freeze 23:59** |
| 12 | Wed 16 | Full test pass, security review, bug fixing | TEST_REPORT, SECURITY_REVIEW | 6 | No critical/high bugs |
| 13 | Thu 17 | Fresh-site install test, demo data seeder, docs, distribution link | Install link, README | 5 | Clean install on second site works |
| 14 | Fri 18 | Demo script, record video (+ backup take) | YouTube unlisted draft | 6 | Video < 5 min reviewed by you |
| 15 | Sat 19 | Devpost text, screenshots, Marketplace decision | Devpost draft | 4 | **Gate 5**; you submit |
| 16–18 | 20–22 Dec | Buffer only (deadline Tue 22 Dec 12:00 PT) | — | — | — |

## 15. Risk register

| # | Risk | L | I | Mitigation |
|---|---|---|---|---|
| R1 | Forge demands billing details | M | H | Check Day 1; you decide; usage within free allowance |
| R2 | Rovo action/agent not usable on demo site | L | H | POC Day 2; fallback: rovo:mcp only, or drop to no-bonus |
| R3 | TWG preview unavailable | M | L | It's P1 only |
| R4 | One app across Jira + Confluence install friction | L | M | POC-1 |
| R5 | Scheduled trigger frequency/limits in dev | L | M | Manual "Check now" also exists for the demo |
| R6 | Judges' site lacks Rovo | M | M | Core works without Rovo; instructions say so |
| R7 | Low disk space | H | M | Free space now |
| R8 | Forge CLI logged in as a different Atlassian account (another account) than your Devpost identity | M | M | Confirm which account should own the app |
| R9 | Scope creep | M | H | Feature freeze Day 11 |
| R10 | `rovo:mcp` needs `app.rovo` metadata from 5 Jan 2027 (judging starts then) | M | M | Include it from the start |

## 16. Testing strategy

- **Unit (Jest):** evaluator (every operator, boundaries, missing fields, deleted issues), status machine, dedup of Revisit items, permission filters. Target ≥90% line coverage of the core.
- **Integration:** resolvers against a mocked `requestJira`; then live on tunnel against demo site (JQL, issue fetch, issue create, KVS).
- **E2E (manual scripted, on demo site):** the 7-step journey in §8, run on a *second clean site* before submission.
- **UI:** every button, empty/loading/error state, keyboard navigation, contrast.
- **Security:** scopes review, `asUser` page-permission filter (user B cannot see user A's decisions on a restricted page), input validation on JQL (we never execute user JQL as app without validating it — JQL is read-only but scoped), no secrets, `npm audit`.
- **Performance:** seed 500 tripwires; time one scheduled run vs. 900 s limit; JQL pagination.
- **Regression:** full unit suite on every change; TEST_REPORT rows with ID, expected, actual, evidence. Nothing marked passed unless run.

## 17. Demo strategy (target 3:45)

1. **0:00–0:25 hook:** "In March, this team decided to launch in Q2 — *because* the payments epic would ship in February. In January the epic slipped. Nobody connected the two. The launch failed." Show the Confluence decision.
2. Add two tripwires in 20 seconds.
3. In Jira, push the epic's due date. Click *Check now* (also runs hourly).
4. The decision page turns **At risk**, with the evidence: "Due date moved 1 Feb → 14 Mar, detected 10:02".
5. The owner gets a Jira "Revisit decision" item; the epic's issue panel shows the dependent decision.
6. Rovo: "Which of our decisions are at risk this week, and why?" → answer with evidence and links.
7. Register page: org-wide decision health. Close: "Decisions that tell you when they stop being true."
All data shown is live on the demo site; seed data is labelled fictional.

## 18. Submission strategy

Category: **Apps for Business Teams** (less crowded with AI code reviewers than Software Teams; product, ops and finance decisions). Bonus: **Best Agents**. Install link via `forge` distribution; judge instructions include a one-click "Load demo data" button inside the app so judges get a working scenario in under 2 minutes. Marketplace listing: optional, decide Day 15. You press submit.

## 19. GO / NO-GO

**GO — conditional.** Proceed if Day 1 shows: (a) no forced payment, or you accept a card with $0 expected; (b) the app installs in both Jira and Confluence on a demo site. If Rovo fails on Day 2, still GO without the Agents bonus.

---

**THE WINNING IDEA:** Tripwire — Confluence decisions with assumptions that are continuously checked against live Jira data, and that raise their hand when they stop being true.

**WHY IT CAN WIN:** A demo moment judges remember (a decision turning red because an epic slipped), real depth (rule engine, scheduled checks, evidence, permissions, three surfaces, Rovo agent), and an exact fit with "Build with context. Ship with confidence."

**WHY IT IS DIFFERENT:** Existing decision-log apps record decisions. None watches the assumptions behind them; teams hand-wire Jira, Datadog and spreadsheets to approximate it.

**WHY ATLASSIAN IS ESSENTIAL:** The decision is in Confluence, the evidence is in Jira, the owner is an Atlassian user, and Rovo is where people ask. Only an app inside both products can link them.

**WHAT WE WILL BUILD:** Confluence decision macro, tripwire engine (JQL count, issue field, time), hourly + manual checks, evidence snapshots, Jira Revisit items, Jira issue panel, register page, Rovo agent with reusable actions exposed via rovo:mcp, demo-data loader.

**WHAT WE WILL NOT BUILD:** LLM extraction, Bitbucket, external metrics, Slack/email, auto-invalidation without a human, billing, Obligo.

**HOW WE WILL BUILD IT FOR $0 ADDITIONAL COST:** Deterministic logic, Forge free allowance, KVS storage, free demo site with Rovo, no Forge LLM, no external services. Stop and ask if any billing prompt appears.

**WHERE THE PROJECT WILL BE CREATED:** `/Users/sheharbano/Desktop/Sohaibs/Hackthons/codegeist/tripwire/` (after your approval; `obligo/` untouched).

**HOW WE WILL TEST IT:** Jest unit suite on the pure core, mocked integration tests, live tunnel tests on the demo site, scripted E2E on a second clean site, security and 500-tripwire performance runs, all logged in TEST_REPORT.md.

**FIRST TECHNICAL EXPERIMENT:** Check billing status in the Developer Console; provision a demo site; deploy a throwaway Forge app with a Confluence macro + Jira issue panel + scheduled trigger that runs one JQL count and writes the result to KVS; install it on the demo site in both products.

**YOUR FINAL VERDICT:** Build Tripwire. It is the most original idea on the list with direct evidence of a gap, it can be built well alone in ~11 build days without paid AI, and its demo explains itself in 25 seconds. No win is guaranteed; this maximises the odds.
