# Tripwire: final test plan and win analysis

Written 12 Dec 2026. Deadline Tue 22 Dec, 12:00 PT (Wed 23 Dec 01:00 PKT). 10 days left.
Rule: freeze code on **Thu 17 Dec**. After that, only fixes for bugs found by this plan.

---

## Part 1: Where we stand against the judging criteria

The five criteria are weighted equally, and judges **install and test the app**.

| Criterion | Our strength | Weakness a judge could hit | Risk |
|---|---|---|---|
| Technological implementation | Real engine (resumable, deduplicated), 5 tripwire kinds, 3 products, 154 tests, properties-based storage | **Permissions not proven live with a 2nd user**; production hourly run not proven; MCP not called live | Medium |
| Design (complete product) | Card, register, panel, respond, demo loader | Register's empty state has no Refresh; stale Revisit key in the demo box (B18); **dark mode and keyboard use never checked**; creating your *own* decision is not in the judge guide | Medium |
| Potential impact | Clear pain, clear personas | Video and Devpost say little about *who* would use it daily and how much time it saves | Medium |
| Innovation | "Decisions that watch their own assumptions" is new; no other app watches decisions | Needs to be said in the first 10 seconds of the video | Low |
| Presentation | Script and Devpost draft ready | No screenshots or diagram in the README; video not recorded | High until recorded |
| Bonus: Best Agents | 4 reusable actions, MCP, skill.md, truthful answers | **Most judge sites won't have Rovo on.** Agent only tested on the dev install; never tested in Jira chat | High |

### The three biggest risks to winning
1. **A judge hits an error in the first 2 minutes.** Fresh site, wrong order of steps, only one product installed, Rovo off, or network slowness. Mitigation: test matrix A below, plus clearer README.
2. **The install screen looks scary.** It lists "Manage Jira global settings" and "Delete pages". Judges notice over-broad permissions. Mitigation: improvement I-1.
3. **The Best Agents bonus can't be judged** because the judge's site has no Rovo. Mitigation: improvement I-3 (show it clearly in the video, add Rovo setup steps, screenshots in the README).

---

## Part 2: Improvements, ranked by effect on winning

Do **Must** items before the freeze. **Should** items only if Must is finished by Tue 15 Dec. Skip **Could** unless there is spare time.

| ID | Priority | Change | Why it raises the score | Effort |
|---|---|---|---|---|
| I-1 | Must | **Check and cut scopes.** Test whether `manage:jira-configuration` is really needed: in dev, remove it, deploy and load the demo. Keep it only if creating the project fails without it. Explain each scope in a short "Permissions" table in the README. | Trust; Design; Tech | 1–2 h |
| I-2 | Must | **Fix the empty-state register.** After loading demo data, refresh the list automatically (or show Refresh). Fix B18: the demo box should read the decision's *current* Revisit key. | The first thing a judge sees | 1 h |
| I-3 | Must | **Rovo for judges.** README: how to turn on Rovo (where in admin, whether the free plan has it; verify first). Add 2 screenshots of real Rovo answers to the README and Devpost so the agent can be judged even without Rovo. Test the **production** agent on the judge-test site after turning on Rovo. | Bonus prize | 2 h |
| I-4 | Must | **"Make your own decision" in the README** (5 steps: new page → insert Tripwire decision macro → Record → Add assumption → Check now). Test it on production. | Shows it isn't a "single hardcoded demo path" (quoted criterion) | 1 h incl. test |
| I-5 | Must | **README presentation:** hero screenshot of the At-risk card, a small architecture diagram (Confluence ↔ properties ↔ Jira ↔ Rovo), a "Runs on Atlassian" note (the deploy said v2.1.0 is eligible; check what can honestly be claimed). | Presentation, trust | 2 h |
| I-6 | Should | **Only one product installed:** if a judge installs only Confluence, the macro and register should say "Install Tripwire in Jira too" instead of a raw error. Test, then fix if needed. | Avoids a broken first impression | 1–2 h |
| I-7 | Should | **Agent conversation starters** match the demo ("Which decisions are at risk and why?", "What depends on TRIPDEMO-1?"). Check the agent answers in Jira's Rovo chat too. | Bonus | 30 min |
| I-8 | Should | **Impact story** in the Devpost and the video's first 20 s: a concrete scenario and the cost of finding out late. Add a "Who it's for" section (Priya, Marco, Dana). | Impact | 1 h |
| I-9 | Could | A Marketplace listing (a separate bonus, but only one bonus can be won, and Best Agents fits better). **Skip.** | — | — |
| I-10 | Could | Teamwork Graph tripwire. **Skip:** new risk this late. | — | — |

---

## Part 3: Full test plan

### Sites and users
| Code | Site | Install | Use |
|---|---|---|---|
| S1 | dev site (one-atlas-huty) | development | Rovo, video recording |
| S2 | judge-test site (sz26) | **production** | Everything a judge does |
| U1 | you (site admin) | — | all tests |
| U2 | a 2nd free user invited to S2 (your other email, *not* the excluded account) | — | permission tests. Ask before inviting. |

Record every result in TEST_REPORT.md as PASS / FAIL + evidence (a screenshot name or quoted text). A FAIL becomes a BUG_TRACKER entry.

### A. Judge path on production (S2): run twice, before and after the freeze
| ID | Step | Expected |
|---|---|---|
| A1 | Uninstall Tripwire from S2 (both products), reinstall from the README link | Both installs succeed; note the retries |
| A2 | Apps → Tripwire | Empty register with demo box, spaces listed |
| A3 | Load demo data | Done in < 90 s; the list shows 3 decisions without a manual reload (I-2) |
| A4–A8 | README steps 4–8 (Respond, Jira panel, slip + Check now, Rovo, Remove) | Same as the 6 Dec run, Rovo included this time |
| A9 | Load demo data again after Remove | Works, or a clear message about the TRIPDEMO key in the trash (B16) |
| A10 | Time the whole path with a stopwatch | Under 5 minutes |

### B. Build-your-own decision (S2, production)
| ID | Test | Expected |
|---|---|---|
| B1 | New page → insert macro → Record decision (title, owner, date) | Saved; labels added; appears in the register |
| B2 | Add one of each tripwire kind: due date, status, JQL count, review date, page changed | Each saved with a baseline value |
| B3 | Invalid input: bad issue key, a JQL syntax error, empty statement, a past review date | A clear inline error, nothing saved |
| B4 | Break each kind in turn (change due date, set status Won't Do, add issues over the threshold, set the review date to today, edit the watched page) + Check now | The right state, evidence text, health (At risk vs Needs review) |
| B5 | Respond: Reaffirm (no new limit), Revise, Supersede | History, Revisit item closed with the note; superseded is final |
| B6 | Remove an assumption; edit the decision; delete the macro from the page | Health recomputed; no crash; the register handles the missing macro |
| B7 | Page with 2 decisions? (if the macro allows it) | Defined behaviour, no data mix-up |

### C. Permissions (S2, U2): the biggest unproven claim
| ID | Test | Expected |
|---|---|---|
| C1 | U2 can view but not edit the decision page | Card visible; Edit/Respond/Add hidden or refused |
| C2 | Page restricted to U1 only | U2: not in the register; Jira panel shows "1 restricted decision" count only; Rovo doesn't mention it |
| C3 | U2 has no access to a Jira project; tries to add a tripwire on its issue | Refused with a clear message |
| C4 | U2 (not an admin) opens the demo box | Load/Remove not offered or refused |
| C5 | U2 asks Rovo "Which decisions are at risk?" | Only decisions U2 can view |

### D. Background engine (production)
| ID | Test | Expected |
|---|---|---|
| D1 | Slip a due date, *don't* click Check now, wait 1–2 hours | The card changes on its own and "Checked" time updates (proves the production hourly trigger) |
| D2 | Two decisions trip in the same run | One Revisit item each, no duplicates |
| D3 | Revisit item closed manually in Jira, tripwire still broken | Next run creates a new one (as on 6 Dec) |
| D4 | Decision owner deactivated/unassignable | Revisit still created, unassigned, no crash |

### E. Rovo and MCP
| ID | Test | Expected |
|---|---|---|
| E1 | Production agent on S2 (after Rovo on): the 4 starter questions | Correct, linked, no invented data |
| E2 | "Explain decision Move HQ to Mars" / "What depends on ABC-999?" | Says it can't find it |
| E3 | suggest-tripwires on a page mentioning TRIPDEMO-3 | Suggestions only; says to use Add assumption |
| E4 | Agent in Jira's Rovo chat | Same answers |
| E5 | MCP: add the Tripwire actions to a new agent in Rovo Studio and ask one question | Works. If it can't be tested, say so honestly in the Devpost |

### F. Quality
| ID | Test | Expected |
|---|---|---|
| F1 | Dark mode (Confluence + Jira theme) | Card, register and panel readable; badges have contrast |
| F2 | Keyboard only: tab through the card, modal and register filters | Everything reachable; Esc closes modals |
| F3 | Narrow window (1024 px) and browser zoom 150 % | No broken layout |
| F4 | Slow network (Chrome DevTools "Slow 3G") | Loading states shown, no double saves |
| F5 | Two tabs: Respond in tab 1, Check now in tab 2 | No lost data (version retry) |
| F6 | `npm run check`, `npm audit`, `forge lint` | All pass; the known prosemirror advisory documented |

### G. Lifecycle
| ID | Test | Expected |
|---|---|---|
| G1 | Upgrade: deploy a new version while decisions exist | Data kept; no reinstall prompt unless scopes changed |
| G2 | Uninstall, then reinstall | Old decisions still render (data is in page/issue properties) |
| G3 | Install in Confluence only | Helpful message (I-6) |

---

## Part 4: Schedule

| Day | Work |
|---|---|
| Sat 12 | Fix the network access to Atlassian. I-1 scope test. I-2 fixes. |
| Sun 13 | I-4 build-your-own test (B1–B7). I-6. Invite U2 (with your OK) and run C1–C5. |
| Mon 14 | Turn on Rovo on S2; E1–E5; I-3, I-7. Start D1 (wait for the hourly run). |
| Tue 15 | F1–F6 quality checks, fixes. I-5 README visuals, I-8 impact text. |
| Wed 16 | Deploy production; full run A1–A10 (first pass); G1–G3. |
| **Thu 17** | **Code freeze.** Reset the demo; record the video (you) + backup take. |
| Fri 18 | Edit and upload the video (Unlisted). Final A1–A10 pass on production. |
| Sat 19 | Gate 5: you review the Devpost; I check every link. **You submit.** |
| 20–22 | Buffer. Only emergency fixes. |

## Part 5: Definition of done before submission
- [ ] A1–A10 pass twice on production, including Rovo
- [ ] C1–C5 pass (or each failure fixed)
- [ ] D1 proves the production hourly run
- [ ] No open critical/high bugs; every low bug listed honestly
- [ ] Scopes justified in the README
- [ ] Video < 5 min, public at submit time, no copyrighted music
- [ ] Every Devpost claim matches TEST_REPORT.md
