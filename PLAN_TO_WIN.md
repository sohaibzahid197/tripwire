# Plan to win: Tripwire, Codegeist 2026

Hard deadline: **22 Dec 2026, 12:00 PT** (22 Dec, 1:00 AM Pakistan time).
Target: **submitted by 19 Dec**, polished by 20 Dec, nothing touched after.

Owner key: **[C]** = Claude does it · **[S]** = Sohaib does it

---

## Day 1: Sun 13 Dec (today), quick wins
| # | Task | Who | Done when |
|---|---|---|---|
| 1 | ✅ Fix the `skill.md .` typo in DEVPOST.md | C | Committed |
| 2 | ✅ Rewrite "Inspiration" with a one-scene hook ("The launch slipped. The decision page still said Go.") | C | You approve the wording |
| 3 | ✅ Strengthen "Accomplishments" with provable facts: 176 tests, 3 independent review rounds, clean install on a new site, MCP tested from an outside client | C | Every fact matches TEST_REPORT.md |
| 4 | ✅ Mark the first line of DEVPOST.md "DO NOT PASTE" | C | Clear in file |

## Day 2: Mon 14 Dec, keep the app valid while judging runs
| # | Task | Who | Done when |
|---|---|---|---|
| 5 | ✅ Already in manifest since 6 Dec and live in prod 3.6.0. Add `app.rovo` metadata to the manifest (required from 5 Jan 2027) | C | `forge lint` clean, 176 tests pass |
| 6 | ✅ Not needed (no code change). Deploy to dev, then production; `forge whoami` first | C | Prod version bumped, judge site still works |
| 7 | ✅ Done 13 Dec (MCP + judge site). Smoke test on the judge site: register, card, Check now, Jira panel, MCP list-decisions | C | All PASS, added to TEST_REPORT |
| 8 | ✅ Checked 13 Dec: Rovo is not active on the judge site and the only option is "See plans", so it was skipped. DEVPOST now points judges to the MCP path instead. Check if Rovo can be turned on for the judge site **for free** (no trial, no card). If not, skip it. | C checks, S decides | Either on and tested, or skipped and noted |

**Code freeze after Day 2.** No more features. Only fixes for real bugs.

## Days 2–4: 14–16 Dec, video (biggest scoring item)
| # | Task | Who | Done when |
|---|---|---|---|
| 9 | Record the voice-over in iMovie on `video/tripwire-demo-silent.mp4`, reading `video/VOICE_LINES.md` | S | Export at 1080p into `video/` |
| 10 | Review: length under 3 min, audio level, timing vs screen, no third-party logos, no email visible | C | Written OK or a list of fixes |
| 11 | Fix anything found, re-export | S | Final file |
| 12 | Upload to YouTube as **Public** (not Unlisted), title "Tripwire: decisions that warn you when their assumptions break" | S | Link works in a private window |

## Days 2–5: 14–17 Dec, real-world proof (optional, high value)
| # | Task | Who | Done when |
|---|---|---|---|
| 13 | Show the 3-minute video to 1–2 real people who own decisions (PM, team lead, ops). Ask: "Would this have caught a problem you had? What's missing?" | S | Real answers written down |
| 14 | Add one honest line to DEVPOST ("Shown to a PM at X; feedback: …"). Skip if nobody answers. **Never invent.** | C writes, S approves | Line added, or section left out |

## Day 6: Fri 18 Dec, final checks before submit
| # | Task | Who | Done when |
|---|---|---|---|
| 15 | Paste the YouTube link into DEVPOST.md and README | C | Committed and pushed |
| 16 | Open the install link in a private window and confirm it reaches the install page | S | Works without being signed in to the dev account |
| 17 | Read the public GitHub repo as a stranger: README renders, screenshots load, no email or secrets | C | `git grep` clean |
| 18 | Final production check: hourly run fresh, demo data present (3 decisions: 1 At risk, 1 Needs review, 1 Healthy, or as left after Respond) | C | Screenshot saved |

## Day 7: Sat 19 Dec, submit
| # | Task | Who | Done when |
|---|---|---|---|
| 19 | On Devpost: paste DEVPOST.md (without the first line), upload the 6 screenshots in order, add video, GitHub and install links, pick the category and the Best Agents bonus | S | Form filled |
| 20 | Tick the eligibility boxes and click **Submit** | S | Confirmation email received |
| 21 | Check the public project page as a logged-out visitor | C | Video plays, images load, links work |

## Days 20–21 Dec, buffer only
- Small text edits on Devpost if needed (Devpost allows edits until the deadline).
- No deploys unless something is broken.
- **22 Dec: do nothing.** It's already past the deadline in Pakistan.

---

## Rules that still apply
- Zero cost: no trials, no card, no Forge LLM.
- No invented numbers, users or quotes.
- No third-party logos in screenshots or the video.
- Only you submit, tick agreement boxes, or publish anything public.

## What judges score and where we stand
| Criterion | Our evidence | Gap |
|---|---|---|
| Quality of idea | Unique: watches decisions, not just logs them | Hook in the opening (task 2) |
| Implementation | Full loop across Confluence, Jira and Rovo; 176 tests; MCP tested | None |
| Potential impact | Clear use cases | Real-people proof (tasks 13–14) |
| Presentation | Screenshots ready | **Video voice-over (tasks 9–12)** |
| Best Agents | 4 reusable actions, MCP, tested live | Judges may not have Rovo (task 8; video covers it) |
