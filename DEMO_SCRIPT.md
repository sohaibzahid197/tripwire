> **Superseded.** This is an old draft. The final video script is video/SCRIPT_V2.md.

> Superseded by VIDEO_SCRIPT.md (final).

# Tripwire demo video script (target 3:30, hard limit < 5:00)

**Rules:** public YouTube video, English, no music (or only royalty-free music you have the rights to), no third-party logos except Atlassian's own UI.
**Site:** the dev site (Rovo is enabled there). Demo data freshly loaded right before recording.
**Setup:** Chrome, 1440×900 or larger window, zoom 110 %, notifications off, bookmarks bar hidden. Close the Jira Quickstart panel beforehand.
**Tabs open in this order:** (1) Apps → Tripwire register, (2) "Launch Atlas in Q2" page, (3) Jira TRIPDEMO-2, (4) Jira TRIPDEMO-1, (5) Confluence home (for Rovo).

| # | Time | Screen | Narration (read slowly) |
|---|---|---|---|
| 1 | 0:00–0:20 | "Launch Atlas in Q2" page, scrolled to the text above the card | "Teams make decisions in Confluence based on assumptions: *payments ships by February*, *no more than five open blockers*. Then Jira moves on: a due date slips. Nobody goes back to the decision. Tripwire fixes that." |
| 2 | 0:20–0:35 | Tab 1: the register | "Tripwire keeps a register of every decision on the site. One is At risk, one needs review, one is healthy." |
| 3 | 0:35–1:10 | Tab 2: the Atlas card; point at each assumption line, then the red one | "Here is the decision card: owner, date, and the assumptions it depends on. Each one is a tripwire on live data: a Jira due date, a status, a JQL count, a review date, or a Confluence page being edited. This one broke: the payments epic is now due after its limit (read the dates on the card). The card shows when it broke and what it was before. Tripwire also opened a Revisit work item for the owner. Just one, never duplicated." |
| 4 | 1:10–1:30 | Tab 4: TRIPDEMO-1 → app actions → **Tripwire** panel | "From Jira, every issue shows which decisions depend on it, and lists only decisions on pages you can see." |
| 5 | 1:30–2:05 | Tab 5: Ask Rovo → `@Tripwire` → "Which decisions are at risk and why?" | "Tripwire is also a Rovo agent. Anyone can ask which decisions are at risk. The answer comes only from real data: evidence, owner, links. Nothing invented. The same actions are an MCP server for other AI tools." |
| 6 | 2:05–2:35 | Tab 2: **Respond → Reaffirm**, new limit: a date after the due date shown on the card, note "Accept the slip; launch moves with it", Save | "The owner responds: reaffirm, revise or supersede, always with a note. The decision is Healthy again, the note goes into its history, and the Revisit item is closed with that note." |
| 7 | 2:35–3:10 | Tab 3: TRIPDEMO-2, move the Due date more than 3 weeks later (read the dates on screen on the day you record). Back to tab 2, click **Check now** | "Then the world moves again: mobile onboarding slips past its limit. Tripwire checks every hour; I'll click Check now. At risk again, with the new evidence and a new Revisit item." |
| 8 | 3:10–3:30 | Tab 1: register, **Refresh**, then the Demo data box | "Judges: install it, click Load demo data, and you get this whole scenario in about a minute. Tripwire runs entirely on Atlassian Forge. No data leaves Atlassian." |

## Recording tips
- Record with QuickTime (File → New Screen Recording) or OBS; both are free. Record the voice separately if the room is noisy.
- Do one full take, then a backup take. Cut dead time (waiting for Rovo) in iMovie (free).
- Rovo answers vary a little between runs. Keep the take where the answer lists the evidence and the Revisit link.
- After recording: a full reset means Remove demo data, then Load demo data again. If the old project is still in the Jira trash, the new one gets the key TRIPDEMO2; use TRIPDEMO2-1/-2 in the tabs and narration.

## Upload
YouTube → Upload → title "Tripwire: decisions that warn you when their assumptions break (Codegeist 2026)" → visibility **Unlisted** until you submit, then **Public**. (Only you upload; I don't publish anything.)
