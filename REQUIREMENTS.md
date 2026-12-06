# Tripwire — Requirements

Status: Gate 2 draft, 5 Dec 2026. Items marked **(A)** are assumptions to confirm.

## 1. Vision
No team keeps acting on a decision whose reasons have quietly expired.

## 2. Problem statement
Teams record decisions in Confluence ("Launch in Q2", "Skip the external audit", "Hire 2 contractors instead of 1 FTE"). Every decision rests on assumptions that live in Jira: an epic ships by a date, bug counts stay low, a dependency gets done. When an assumption breaks, nothing connects the change in Jira back to the decision in Confluence. People find out late, after money or time is spent. Existing decision-log apps record decisions; none watches them (see research/GATE1_REPORT.md §6).

## 3. Personas (A)
| Persona | Role | Needs | Pain today |
|---|---|---|---|
| **Priya** | Product lead, owns launch & roadmap decisions | Know early when a plan's basis changes | Learns about slips in a steering meeting, weeks late |
| **Marco** | Engineering manager, owns architecture/vendor decisions | Revisit choices when their conditions change | ADRs go stale; nobody re-reads them |
| **Dana** | PMO / operations lead | One view of decision health across teams | Chases owners manually in spreadsheets |
| **Sam** | Contributor who edits Jira issues | Know when an issue they touch underpins a decision | Moves a due date without knowing who relies on it |

## 4. Current workflow
Decision page in Confluence (often the built-in Decision template) → work tracked in Jira → periodic review meetings (if any) → assumptions checked by memory.

## 5. Desired outcomes
1. A broken assumption is detected within 1 hour, automatically.
2. The owner is told with evidence (what changed, from what to what, when).
3. Anyone changing a Jira issue can see which decisions rely on it.
4. Leadership can see which decisions are healthy, at risk, or overdue for review.

## 6. Functional requirements
| ID | Requirement | Priority |
|---|---|---|
| FR1 | Create/edit a decision from a Confluence macro: title, owner, decision date, status, rationale (the page itself). | P0 |
| FR2 | Add 1–10 assumptions per decision, each with exactly one tripwire. | P0 |
| FR3 | Tripwire types: **Issue date** (an issue's due date moves later than X), **Issue status** (issue reaches a status / resolution), **JQL count** (count of a JQL query crosses a threshold), **Review date** (a date passes). | P0 |
| FR4 | Hourly scheduled evaluation of all tripwires + "Check now" per decision. | P0 |
| FR5 | Store an evidence record for every state change: tripwire, observed value, expected condition, timestamp, query/issue used. | P0 |
| FR6 | Decision health: Healthy / At risk / Needs review / Revisited / Superseded. App never auto-invalidates; only humans close a decision. | P0 |
| FR7 | When a decision becomes At risk, create **one** Jira work item "Revisit: <decision>" assigned to the owner, linked to the page and the tripped issue(s); never duplicate while open. | P0 |
| FR8 | Owner actions on an at-risk decision: **Reaffirm** (with note, resets tripwire baseline), **Revise** (edit), **Supersede** (mark replaced). All logged. | P0 |
| FR9 | Jira issue panel: decisions that depend on this issue, their health, and which assumption references it. | P0 |
| FR10 | Decision register (Confluence global page): all decisions the user can see; filter by health, owner, space; sort by risk. | P0 |
| FR11 | Rovo agent "Tripwire" with actions: list at-risk decisions; explain a decision's evidence; list decisions depending on an issue; suggest tripwires for a decision (suggestion only — user confirms in UI). | P0 |
| FR12 | Expose the read actions as MCP tools via `rovo:mcp`, plus a public `skill.md`. | P1 |
| FR13 | "Load demo data" in app settings: creates a fictional demo scenario on the current site so judges can test in < 2 minutes. | P0 |
| FR14 | Tripwire type **Page changed** (a linked Confluence page is edited after the decision date). | P1 |
| FR15 | Teamwork Graph: suggest the owner's team / related work via persisted Cypher query. | P2 |
| FR16 | Weekly digest page/comment to owners of at-risk decisions. | P2 |

## 7. Non-functional requirements
| ID | Requirement |
|---|---|
| NFR1 | **$0, no card.** No Forge LLM, no paid APIs, no external hosting. All data in Forge storage / Atlassian ("Runs on Atlassian" eligible). |
| NFR2 | Scheduled run evaluates ≥500 tripwires within the 900 s limit; batches JQL; resumes across runs if needed. |
| NFR3 | UI resolver calls < 25 s; first paint of macro < 2 s on demo site. |
| NFR4 | Permission-aware: users only see decisions on pages they can view, and issue details they can view. |
| NFR5 | Least-privilege scopes; no secrets in code or repo. |
| NFR6 | WCAG 2.2 AA: keyboard reachable, labelled controls, colour never the only signal. |
| NFR7 | Works without Rovo (Rovo features degrade gracefully). |
| NFR8 | Idempotent: re-running a check never creates duplicate Jira items or evidence rows. |

## 8. User stories and acceptance criteria (P0)
**US1 — Record a decision (Priya).** As a decision owner I add the Tripwire macro to my decision page and fill in title, owner, and date.
- AC1.1 Saving with an empty title shows an inline error and does not save.
- AC1.2 After save, the macro shows the decision with health **Healthy** and "No assumptions yet".
- AC1.3 Owner defaults to the current user.

**US2 — Add a tripwire (Priya).** I add "Payments epic ships by 1 Feb" as an Issue-date tripwire on MSD-12, threshold 1 Feb.
- AC2.1 Issue key is validated live; unknown or not-permitted keys show "Issue not found or no access".
- AC2.2 On save the baseline is recorded (current due date) and the tripwire shows **OK** with the current value.
- AC2.3 MSD-12 gains a link to the decision (issue property) within one save.

**US3 — Automatic detection (system).** When MSD-12's due date moves to 14 Feb, the next run marks the tripwire **Tripped**.
- AC3.1 Detected on the next hourly run or "Check now".
- AC3.2 Evidence shows: "Due date 2027-01-28 → 2027-02-14 (limit 2027-02-01), detected <time>".
- AC3.3 Decision health becomes **At risk**.
- AC3.4 Exactly one "Revisit: Launch in Q2" Jira item is created, assigned to the owner, with links. A second run creates none.

**US4 — Respond (Priya).** I open the decision and choose Reaffirm / Revise / Supersede.
- AC4.1 Reaffirm requires a note; health returns to Healthy; the tripwire's limit can be updated; the Revisit item is transitioned to Done if permitted, otherwise commented.
- AC4.2 Every action appears in the decision's history with user and time.

**US5 — See dependents from Jira (Sam).** Opening MSD-12 shows "1 decision depends on this issue: Launch in Q2 — At risk — assumption 'Payments epic ships by 1 Feb'".
- AC5.1 Decisions on pages Sam cannot view are counted as "1 restricted decision" without details.

**US6 — Health overview (Dana).** The register lists decisions with health, owner, tripped count, last checked; filters work; At-risk sort first.
- AC6.1 Empty state explains how to add the first decision and offers "Load demo data" to admins.

**US7 — Ask Rovo (Dana).** "Which decisions are at risk and why?" returns decisions with evidence and links; no invented data.
- AC7.1 Answer only includes decisions the asking user can view.
- AC7.2 With no at-risk decisions the agent says so.

**US8 — Judge setup.** A judge installs the app and clicks "Load demo data".
- AC8.1 Within 2 minutes the judge has a demo Jira project, issues, a decision page with 3 tripwires (1 tripped), and a Revisit item.

## 9. Out of scope
LLM/NLP extraction of assumptions from text; Bitbucket; external metrics (Datadog etc.); Slack/email; multi-site; billing/licensing; automatic decision invalidation; mobile-specific UI; Obligo.

## 10. Success metrics
Demo: detection ≤ 1 hour (≤ 10 s with Check now); 100% of trips produce evidence + exactly one Revisit item; judge setup ≤ 2 minutes. Quality: 0 open critical/high bugs; core unit coverage ≥ 90%.

## 11. Competition requirements mapped
Forge app ✔; integrates Jira + Confluence + Rovo ✔; installation link ✔ (Forge distribution); video < 5 min; category **Apps for Business Teams**; bonus **Best Agents**.

## 12. Assumptions & open questions
1. (A) Personas above match the audience you want to pitch. 
2. (A) Category Business Teams over Software Teams.
3. (A) Tripwires limited to Jira data + dates for P0.
4. Q: Should Reaffirm be allowed only for the owner, or for any page editor? Proposal: owner or page editors.
5. Q: Public GitHub repo (sohaibzahid197) for the submission? Not required by rules; recommended for credibility. Proposal: yes, MIT, near the end.
