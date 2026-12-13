# Tripwire demo video, version 2: shot list and voice script

**Length:** 2:58. **Voice pace:** calm, about 2.3 words per second. Every line below fits its time slot.
**Rule:** every number seen or said must be real and on screen. The voice never says a date or a count. It points at the screen ("this date", "here"), so the script still works whatever dates the demo loader creates.

---

## Data is ready (prepared 13 Dec, 16:50)
| Site | Space | Jira project | State |
|---|---|---|---|
| Judge site (production): tripwire-judge-test-sz26 | Software Development | TRIPDEMO4 | Atlas **At risk**, Revisit TRIPDEMO4-13, 1 Needs review, 1 Healthy |
| Dev site (Rovo shot only): one-atlas-huty | Mobile Development | TRIPDEMO2 | Atlas **At risk**, Revisit TRIPDEMO2-13 |

Open the register on each site: Confluence → Apps → Tripwire, then click **Launch Atlas in Q2**.
Don't click Respond or Check now before recording. If you do, tell Claude and the data will be reloaded.

## Before you record (15 minutes)

**Sites**
- Shots 2–4 and 6–9 are recorded on the **production judge site** (tripwire-judge-test-sz26), so no DEV badge appears.
- Shot 5 (Rovo) is recorded on the **dev site** (one-atlas-huty), because Rovo isn't active on the judge site. The Confluence page there shows no DEV badge. Before recording, check that the Rovo panel shows no DEV label.

**Data** (Claude prepares this the day before)
- Fresh demo data on both sites: **Atlas At risk**, one Revisit item open, 3 assumptions.
- Use a space with a neutral name, not "Employee Onboarding".

**Chrome window**
- Use a separate Chrome profile with no extensions. This prevents the "Clicking" labels and the white boxes.
- Turn off the bookmarks bar (Cmd+Shift+B).
- Window exactly 1920×1080, page zoom 110%.
- Collapse the Confluence and Jira sidebars.
- Close every other tab. Turn on Do Not Disturb.

**QuickTime**
- File → New Screen Recording → Record Selected Portion, set to the Chrome window.
- Record **each shot as its own clip**. A mistake then costs one shot, not the whole video.
- In each shot, hold still for **2 seconds at the start and end**. Claude trims these.

**Mouse**
- Move slowly. Rest the pointer on the thing the voice is talking about. Never circle it around.

---

## Shot list and voice

| # | Time | What's on screen (what you do) | Voice (read exactly) |
|---|---|---|---|
| 1 | 0:00–0:07 | **Title card** (Claude makes it): "Tripwire: decisions that warn you when their assumptions break." Small line under it: "Built on Atlassian Forge · Confluence · Jira · Rovo" | "Every team makes decisions on assumptions. But nobody watches the assumptions." |
| 2 | 0:07–0:22 | Confluence page "Decision: Launch Atlas in Q2". Scroll so the whole Tripwire card is visible. Rest the pointer on the red **At risk** label. | "This is a launch decision in Confluence. Tripwire has marked it **At risk**. Nobody had to notice. Tripwire checks every hour." |
| 3 | 0:22–0:40 | Pointer moves slowly along the **No longer holds** assumption: its rule line, then "Now: …", then "Broke …". | "Here's why. The decision assumed payments ships two weeks before launch. In Jira, the payments due date moved past that limit. Tripwire shows the value now, the limit, and exactly when it broke." |
| 4a | 0:40–0:50 | Pointer on the yellow box "This decision needs a response", then click the Revisit item link. | "It also opened one Revisit work item in Jira for the decision's owner. Only one, however often it checks." |
| 4b | 0:50–1:08 | Jira opens on the payments epic (**TRIPDEMO4-1**). Scroll to the **Tripwire panel**: "1 decision depends on this issue", At risk. | "And from the Jira side, every issue shows which decisions depend on it. Whoever moves this date can see what it puts at risk." |
| 5 | 1:08–1:38 | **Dev site.** Confluence decision page, open Rovo, choose the **Tripwire** agent, and type: *Which decisions are at risk, and why?* Wait for the answer. Scroll it slowly once. | "Anyone can ask the Tripwire agent in Rovo. It answers only from real data: the decision, the owner, the assumption that broke, the evidence, and links to the Jira issues. If it can't find something, it says so. The same four tools are also an MCP server." |
| 6a | 1:38–1:55 | **Judge site.** Jira issue "Atlas mobile onboarding flow" (**TRIPDEMO4-2**). Click **Due date** and set it to a date **after** the limit shown on the card. | "Now, a live change. The mobile onboarding work slips. I'll move its due date past the limit this decision depends on." |
| 6b | 1:55–2:10 | Back to the decision page. Click **Check now**. Wait until the second assumption turns **No longer holds**. | "Back on the decision, I'll check now instead of waiting for the hourly run. The second assumption breaks, with the new date as evidence." |
| 7 | 2:10–2:32 | Click **Respond**. Choose **Reaffirm**. Set a new limit **after** the new due date. Type the note *Onboarding slips two weeks; launch still works. Accept it.* Click **Save response**. | "The owner responds. Reaffirm, revise, or supersede, always with a reason. Here they accept the slip and set a new limit. The note is kept in the decision's history." |
| 8 | 2:32–2:44 | The card turns **Healthy**. Pointer on "Recent activity": the note, then "Closed TRIPDEMO4-13". | "The decision is healthy again, the Revisit item is closed, and the history shows who decided what, and why." |
| 9 | 2:44–2:52 | Open the **Tripwire decisions** register. Pointer on the health filters. | "And one register shows every decision on the site, at risk first, filtered by what each person can see." |
| 10 | 2:52–2:58 | **End card** (Claude makes it): "Tripwire. Install link and code: see Devpost." | "Tripwire. Decision logs remember what you decided. Tripwire tells you when the reasons stop being true." |

**Spoken:** about 330 words, roughly 2:25 of speech plus pauses. It fits 2:58.

---

## Tips for the voice
- Record the voice **after** Claude has joined the clips, reading against the final picture.
- Read the bold words a little more strongly.
- Leave a short breath before each new shot.
- If you stumble, stop, wait 2 seconds and reread the whole line. Claude cuts the mistake.

## Rovo prompts
Shot 5 uses one question (a second take if needed). Don't ask anything else, so Rovo use stays minimal.

## After recording, Claude will
1. Trim and join the clips, and add the title and end cards.
2. Check every frame: no bot labels, no DEV badge, no email, no third-party logos, no blank boxes.
3. Send you the silent cut with this script's times, for the voice-over.
