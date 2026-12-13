# Test Report

Only tests that were actually run are listed. Evidence = command output or screenshot reference.

## Automated (Jest) — run 5 Dec 2026
| ID | Area | Tests | Result | Evidence |
|---|---|---|---|---|
| UT-DOM | Domain core: evaluators (4 kinds, boundaries, missing data), health derivation, hysteresis, unknown handling, idempotency, respond (reaffirm/revise/supersede), history cap, validation | 73 | PASS | `npx jest --coverage`: 74/74 pass; domain lines 100%, branches 96.8% |
| UT-VER | Version smoke | 1 | PASS | same run |

## Live (demo site one-atlas-huty)
| ID | Test | Result | Evidence |
|---|---|---|---|
| LV-001 | Real app `tripwire` deploys to development and installs in Jira + Confluence | PASS | `forge deploy` / `forge install` output, 5 Dec |
| LV-002 | POC app uninstalled from both products | PASS | `forge uninstall` output |

## M4 live test — 5 Dec 2026 (one-atlas-huty, development, app v3)
| Check | Result |
|---|---|
| Macro "Tripwire decision" inserts and renders the empty state on page 3014675 | PASS |
| Record decision saves the `tripwire_decision` property and the `tripwire-decision` + `tripwire-healthy` labels | PASS |
| Text fields kept only the last typed character (controlled inputs over the native bridge) | FAIL → fixed (switched to `defaultValue`) → PASS |
| Edit decision updates the title | PASS |
| "Check it now" preview reads MSD-1's real due date; "Watch this assumption" is enabled after preview | PASS |
| Saving the assumption stores the tripwire (state ok, baseline) and writes the MSD-1 `tripwire-links` entry | PASS |
| Open: the preview label said "28 Aug 2025" but stored "29 Aug 2025" (likely date/timezone formatting) | OPEN, fix in M5 |
| Open: the DatePicker shows a stray default (2/18/1993) when empty | OPEN, fix in M5 |
| Not tested: permission denial for non-editors (needs a second user) | — |

## M5 live test (6 Dec 2026, dev v3.2+)
| Check | Result |
|---|---|
| Unit: engine tests (US3 detection, evidence, single Revisit, closed→replaced, unassignable owner, no issue type, review-only, runAll budget) | PASS (108/108) |
| MSD-1 due date moved to 14 Feb 2027 → "Check now" marks it "No longer holds", health **At risk**, labels `tripwire-at-risk` | PASS |
| Evidence: "Due date 14 Feb 2027 is after the limit 1 Feb 2027 (was: Due 29 Aug 2025 · limit 1 Feb 2027)" | PASS |
| Revisit item MSD-19 "Revisit: Launch onboarding portal in Q1": a Task assigned to the owner, linked to MSD-1, with a link to the page | PASS |
| Second "Check now" creates no new item (JQL finds only MSD-19) | PASS |
| asApp Jira calls work from the Confluence installation | PASS |
| Previous "28 vs 29 Aug" note: not a bug (misread of a scaled screenshot); the stored value and label agree | CLOSED |
| Stray date "2/18/1993" was the DatePicker's default placeholder, now replaced with "Choose a date" | FIXED (not re-checked live) |
| Hourly trigger running the new engine (Confluence install only) | PENDING next hourly run |

## M6–M7 live test (6 Dec 2026)
| Check | Result |
|---|---|
| Unit: respond (reaffirm with new limit, without, revise with no Done transition, supersede is terminal, empty note rejected) | PASS (113/113) |
| US4: "Respond" → Reaffirm with new limit 1 Mar 2027 + note → card **Healthy**, assumption "Holds", limit 1 Mar | PASS |
| AC4.1: MSD-19 got the comment "Reaffirmed in Tripwire: …" and moved to **Done**; the card shows "Closed MSD-19" | PASS |
| AC4.2: the note appears in the history with its time | PASS |
| US5: the Jira panel on MSD-1 shows "1 decision depends on this issue", Healthy, link to the page, and the assumption with its value | PASS |
| Old POC link entry (no pageId) is hidden from the panel | PASS |
| After a response the "Now" text still said "limit 1 Feb" until the next check → now re-checks right after responding (deployed) | FIXED, not re-checked live |
| AC5.1 restricted-page count | NOT TESTED (needs a second user) |
| Supersede, Revise in the UI | Unit-tested only |

## M8 + M10 — Register page and demo loader (2026-12-06)
Unit: 126/126 pass (new `test/demo.test.ts`: loader steps, idempotency, resume, due-date fallback, admin gate, existing-project refusal, remove, macro ADF, register sort/list, old-format pages skipped).

Live on one-atlas-huty (development, app v4):
- **US6 register** (Confluence Apps → Tripwire): filter buttons with counts (All 4 · At risk 1 · Needs review 1 · Healthy 2 · Can't check 0 · Superseded 0), table Health/Decision/Owner/Space/Assumptions/Last checked, At risk sorted first. PASS.
- Bug found and fixed: the old POC page's property made the register crash (TypeError); old-format decisions are now skipped (test added).
- **US8 demo loader**: Load demo data into space EO created TRIPDEMO, 12 issues, 3 decision pages with the macro, Revisit item TRIPDEMO-13, in about 40 s (under 2 min). "Launch Atlas in Q2" is At risk (1 of 3 assumptions no longer holds, with evidence), "Defer SOC 2" is Needs review and "Use one vendor" is Healthy. PASS.
- The new pages took about 10 s to appear in the register (Confluence search index lag).
- Not tested live: Remove demo data. Known limitation: Jira keeps a trashed project's key, so reloading right after a remove may fail with "TRIPDEMO already exists" until the trash is emptied.
- Not built: "Owned by me" replaces a full owner picker; the separate admin settings page (S7) is folded into the register's Demo data section.

## M9 — Rovo agent (2026-12-06)
Agent "Tripwire" (`rovo:agent`) with 4 GET actions: list-decisions, explain-decision, decisions-for-issue, suggest-tripwires. Searches run as the user (asUser), so only pages the user can view are returned (AC7.1). Empty results carry an explicit "no decisions match, don't guess" note (AC7.2). Suggestions are read-only.
Unit: 132/132 pass (new `test/rovo.test.ts`: attention list with evidence/links/Revisit, empty result, hidden pages excluded and counted as restricted, explain by title/current page/ambiguous/missing, issue lookup incl. bad keys, page-mention suggestions).
Deployed as development v4.3.0 and upgraded in Confluence and Jira.
Live Rovo chat (Confluence, @Tripwire, development v4.3+):
- "Which decisions are at risk and why?" → 1 at risk, "Launch Atlas in Q2", with the observed value, the limit, the TRIPDEMO-1 link and Revisit item TRIPDEMO-13. PASS (US7).
- Found: owner shown as "Unknown user" (the app lacked the `read:jira-user` scope) and raw ISO times. Fixed: added the scope and readable times ("5 Dec 2026, 23:14 UTC"). Re-asked: owner "Sohaib Zahid". PASS.
- "Which decisions need attention and why? Also, what depends on TRIPDEMO-2?" → At risk + Needs review with evidence; TRIPDEMO-2 → Launch Atlas, assumption holds. Two actions used in one answer. PASS.
- "Explain 'Move HQ to Mars'" → bug: an unmatched title fell back to the current page and returned Launch Atlas. Fixed (the current page is used only when no title is given; test added). Re-asked: "I don't see any decision titled 'Move HQ to Mars' that you have permission to view." PASS (no invented data).
- Not tested live: AC7.1 with a second user; suggest-tripwires; Jira-side Rovo chat.
Unit: 133/133.

## M11 — MCP server, skill.md, page-changed tripwire (2026-12-06)
- **FR12:** the `rovo:mcp` server "Tripwire" exposes the 4 read-only actions; `app.rovo` metadata (tag, description, keywords) is in place for the 5 Jan 2027 requirement. `forge lint` is clean and the deploy succeeded (v5.2.0+). Public `skill.md` added at the repo root (tools, answer rules, example; fictional names). **Not verified live:** calling the MCP tools from Rovo Studio or an external MCP client (Studio needs a new agent on the site; external access needs the admin toggle).
- **FR14 page changed:** new tripwire kind `page_changed` {pageId, since}. It trips when the watched page's latest version was created on or after `since`. It counts as soft (like a review date), so the decision becomes **Needs review**, not At risk, and no Revisit item is created. The form accepts a page link or an id. Respond can set a new "since" date.
  - Live: on "Launch onboarding portal in Q1", added "The POC test page stays as agreed" watching page 2850826 from 6 Dec. The preview showed "last edited 5 Dec 2026 (version 3)", Holds. After editing the test page (adding one paragraph) and clicking Check now: No longer holds, "edited on 6 Dec 2026 (watching from 6 Dec 2026)", history shows "(was: … version 3 …)", and the decision is **Needs review**. PASS.
  - Found and fixed: the rule was originally "edited strictly after the date", so same-day edits were missed. It is now "on or after".
- Unit: 140/140 (new `test/pageChanged.test.ts`).

## M12 — QA pass (2026-12-06)
- Typecheck, lint and **153/153** tests pass. Coverage: statements 93.5%, lines 97%; domain 99%. Target was 90%.
- Independent code review found 8 issues (3 high). All fixed with regression tests (`test/qa.test.ts`). See BUG_TRACKER B7–B15 and SECURITY_REVIEW.md.
- **Performance** (`test/perf.test.ts`): 500 tripwires (50 decisions × 10) take 352 API calls per full run, about 53 s at 150 ms per call. Target was under 900 s. This exposed B10 (the run was cut at 20 s), now fixed.
- `npm audit`: fixed what's non-breaking. The remaining `prosemirror-view` advisory is assessed as not exploitable (SECURITY_REVIEW.md).
- Live regression after deploy (dev v5.4.0):
  - the decision card loads;
  - Check now on the at-risk demo decision adopted the existing Revisit item TRIPDEMO-13 with no duplicate (a JQL search finds only TRIPDEMO-13);
  - the register shows At risk 1 · Needs review 2 · Healthy 1.
  PASS.
- Not verified yet: the next hourly log line (install=confluence, no error for page 2850826); the second-user restriction tests; the clean install on a second site (M13).

## M13 — Ship (2026-12-06)
- Hourly fix confirmed in logs (13:24 UTC): `install=confluence start=0 checked=4 … errors=0`.
- Production deploy: v2.0.0.
- Public repo https://github.com/sohaibzahid197/tripwire: a single-commit snapshot (no private history), author shown via GitHub noreply, no personal email in the files.
- Distribution: "Sharing with anyone" for Confluence + Jira. Support contact is GitHub issues; privacy and terms link to PRIVACY.md and TERMS.md; personal data: No (account IDs stay only in the customer's own page properties). Installation link generated.
- Pending: the install link still needs adding to the README (the browser tool won't read signed links, so it must be copied manually). Clean install on a second site is not done yet (needs a second free site created by the account owner).

## M13b — Clean install as a judge (production v2.1.0, 6 Dec 2026)

New free site (Confluence + Jira, trial, no card entered), installed from the README's distribution link.

| README step | Result |
|---|---|
| Install in Confluence + Jira | Pass. Jira first try; Confluence failed once, then installed on retry |
| 1. Apps → Tripwire | Pass, register shows the empty state |
| 2. Load demo data | **Failed on v2.0.0** (space list empty: new site's space has type `onboarding`; B17). Fixed + deployed v2.1.0, then Pass: TRIPDEMO, 12 issues, 3 pages, Revisit TRIPDEMO-13 in ~40 s |
| 3. Register | Pass after page reload: At risk / Needs review / Healthy, at risk first. The empty state has no Refresh button, so a reload is needed |
| 4. Respond → Reaffirm with new limit | Pass: Healthy; TRIPDEMO-13 → Done with the note as a comment |
| 5. Jira panel on TRIPDEMO-1 | Pass: "1 decision depends on this issue" (first attempt failed during a local network outage, not the app) |
| 6. Move TRIPDEMO-2 due date + Check now | Pass: At risk, new Revisit TRIPDEMO-14 (13 was closed) |
| 7. Rovo | Not tested: Rovo not enabled on the new site |
| 8. Remove demo data | Pass: pages + project trashed, register back to empty (first live test) |

New low bug B18 (stale Revisit key in demo status line).

## Must items — live on production (13 Dec 2026, judge-test site)
| Test | Result |
|---|---|
| Forge whoami before deploy: the project account | PASS |
| Scope audit vs Jira OpenAPI spec: `manage:jira-project` unused → removed; `manage:jira-configuration` required for POST/DELETE project | Done; production 3.0.0 (major), installs upgraded |
| Empty register shows Refresh | PASS |
| A9 load again after Remove (B16) | FAIL on 2.1.0 ("the demo Jira project was rejected") → fixed → PASS: demo created as TRIPDEMO2 |
| Register fills in by itself after loading (no reload) | PASS: 3 decisions, At risk first |
| Demo box shows the current Revisit key (B18) | PASS (TRIPDEMO2-13) |
| B1 own decision: `/Tripwire` → click "Tripwire decision" → publish → Record decision | PASS (pressing Enter before the menu item finished loading inserted nothing; README says to click) |
| B2 status tripwire with live preview ("Holds · Status: Backlog") | PASS |
| B4 move TRIPDEMO2-5 to Done → Check now → At risk, evidence, Revisit TRIPDEMO2-14 | PASS |
| D1 hourly run on production: TRIPDEMO2-2 due moved to 20 Mar 2027 at 21:22 UTC, no Check now | **PASS.** The scheduled run tripped "Mobile onboarding is ready before launch" at 02:57 local (21:57 UTC) on its own; the decision went from 1 to 2 broken assumptions; all 4 decisions show the same scheduled check time. Proof: docs/proof/d1-hourly-trip-production.jpg |
Tests: 161/161.


## Review round 2 (13 Dec 2026)
10 read-only reviewers. Fixed: a read failure after Reaffirm re-tripped the same value (now covered by a test); the Jira issue property no longer stores decision titles or health (ids only); Rovo list-decisions maps health words and rejects unknown ones; explain-decision matches title words in any order; Rovo actions read in parallel; Remove asks for confirmation; heading says "all N hold"; labels on radio groups. Tests: 161/161. Deployed production 3.4.0 and development 6.4.0; card and register verified live on the judge-test site.


## Review round 3 (13 Dec 2026)
10 read-only reviewers. Fixed:
- After a read failure, a reaffirmed value that came back the same stayed on "Can't check" forever; it now returns to ok.
- A value that recovered and later slipped back to the reaffirmed value was not tripped again; it is now.
- A reaffirm with a new limit that still breaks now trips again instead of being hidden.
- An earlier run that created a Revisit item but couldn't save it no longer leads to a second item.
- A check that read values before a person's response no longer overwrites that response.
- Assumptions written straight into the page property are not read as the app (see SECURITY_REVIEW.md).
- Writes to Confluence and Jira (decision, labels, comment, link, transition) are no longer retried after a 5xx, so no duplicate comments or false conflicts.
- Remove demo data keeps pages it couldn't delete, so it can try again; the demo box explains when there is no Confluence space; each load step retries once.
- Card: "Stop watching" works again after a failed remove; the heading counts assumptions that can't be checked; clearing the owner is refused; an empty number is refused.
- Rovo: decisions-for-issue runs in parallel, is capped at 20, and says how a decision depends on the issue; an invalid page id is refused; the prompt treats user text as data.
- New tests for every resolver's permission checks (test/resolvers.test.ts).
Tests: 176/176 (`npm run check`: typecheck, lint, Jest). Deployed production 3.6.0 and development 6.6.0; on the dev site an older decision passed Check now with "all 3 hold" (no false "Can't check").

## Final end-to-end check on production 3.6.0 (13 Dec 2026, judge-test site)
Done after the Forge API token was replaced.
| Step | Result |
|---|---|
| Hourly run at 14:57 on 3.6.0 over decisions made before the target check | PASS: all 4 checked, none show "Can't check" |
| Remove demo data (TRIPDEMO2 and 3 pages) | PASS: only the user's own decision is left |
| Load demo data into Software Development | PASS in about 50 s: TRIPDEMO3, 12 issues, 3 decisions; Atlas At risk with TRIPDEMO3-13, one Needs review, one Healthy |
| Atlas card | PASS: "1 of 3 no longer holds", evidence (due 21 Feb 2027, limit 7 Feb 2027), Revisit item |
| Respond: reaffirm with a note | PASS: Healthy, note saved once, TRIPDEMO3-13 closed |
| Check now after the reaffirm | PASS: still Healthy (the acknowledged slip does not trip again) |
| Jira panel on TRIPDEMO3-1 (opened from the issue's app actions) | PASS: "1 decision depends on this issue", Healthy, no DEV badge |

## MCP server from an outside client (13 Dec 2026, production 3.6.0)
| Step | Result |
|---|---|
| Admin: Expose tools to MCP-compatible apps for Tripwire on the judge-test site | Enabled |
| MCP Inspector 2.19 → Streamable HTTP `https://mcp.atlassian.com/forge/dfe21a0f-1580-4890-81b5-908fd469ed08` | PASS: OAuth sign-in, connected (MCP 2025-03-26), tools/list returned 4 read-only tools |
| `list-decisions` with health `all` | PASS in 4.8 s: 4 decisions with counts (1 At risk, 1 Needs review, 2 Healthy) and evidence |
| `decisions-for-issue` TRIPDEMO3-1 | PASS in 4.5 s: Launch Atlas in Q2, dependsVia "assumption on this issue", recent activity including the reaffirm note |
Proof: docs/proof/mcp-inspector-production.jpg
