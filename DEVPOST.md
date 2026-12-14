<!-- DO NOT PASTE ANYTHING ABOVE THE FIRST --- LINE INTO DEVPOST. It is for you only. -->
# Devpost submission draft

**Project name:** Tripwire
**Tagline:** Decisions that warn you when the assumptions behind them stop being true.
**Category:** Apps for Business Teams
**Bonus prize:** Best Agents: rovo:agent "Tripwire" with four reusable read-only rovo actions (also served through rovo:mcp, with skill.md). It uses the open Confluence page or Jira issue when no input is given.
**Video:** <YouTube link, set to Public before submitting>
**Installation link:** the distribution link in README.md (production, Confluence + Jira)
**Code:** https://github.com/sohaibzahid197/tripwire (MIT)
**Built with:** Atlassian Forge, UI Kit, Rovo agents, Forge MCP (rovo:mcp), TypeScript, Jest
**Image gallery (upload in this order):** docs/screenshots/at-risk-card.jpg, register.jpg, jira-panel.jpg, rovo-answer.jpg, respond.jpg, healthy-again.jpg. Five are frames from the final demo video; register.jpg is a real screenshot of the register page (13 Dec 2026).

---

## Inspiration
The launch date slipped in Jira on a Tuesday. The decision page in Confluence still said "Go". Nobody connected the two until the steering meeting three weeks later.

Decision logs remember what you decided. Tripwire tells you when the reasons stop being true.

Product leads, engineering managers and PMO/ops teams make decisions on top of assumptions: "the payments epic ships two weeks before launch", "we'll have fewer than five open blockers". The decision goes on a Confluence page and the work moves on in Jira. When the assumption quietly breaks (a due date slips, a dependency is cancelled), nothing connects that change back to the decision. People often find out weeks later, in a status or steering meeting, while the team keeps spending on a plan whose reasons stopped being true. Decision logs record decisions. Nothing watches them. Review dates and Jira automation don't know which decision rests on which Jira fact, so a slip never reaches the decision, its owner or its history.

## What it does
When a change in Jira or Confluence (or a passed review date) breaks an assumption behind a Confluence decision, Tripwire marks the decision At risk, opens one Revisit item for its owner, and lets anyone ask Rovo why. The loop is: record → watch → break → Revisit in Jira → respond with a note → history.

Tripwire turns the assumptions behind a decision into **tripwires on live Atlassian data**:

- **Decision card (Confluence macro):** owner, decision date and the assumptions it depends on. Each assumption shows Holds / No longer holds / Can't check, the current value and the value when it was added.
- **Five kinds of tripwire:** Jira due date limit, Jira status/resolution, JQL count threshold, review date, and a Confluence page being edited.
- **Hourly checks** plus **Check now**. When a tripwire breaks, the decision turns **At risk** with the evidence ("Due date 21 Feb 2027 is after the limit 7 Feb 2027").
- **One Revisit work item** in Jira for the owner, linked to the issues that broke. One per at-risk decision (a stored claim prevents duplicates).
- **Respond:** the owner reaffirms (optionally with new limits), revises or supersedes, always with a note. The note goes into the decision's history and closes the Revisit item.
- **Jira issue panel:** every issue shows which decisions depend on it.
- **Register:** every decision on the site, at-risk first, with filters.
- **Rovo agent "Tripwire":** "Which decisions are at risk and why?", "What depends on TRIPDEMO-1?", and suggests assumptions for a page. It answers only from real data, with links, and says so when it finds nothing.
- **MCP server:** the same read-only actions via `rovo:mcp`, with an open `skill.md`. Tested on production on 13 Dec 2026 from the open-source MCP Inspector: OAuth sign-in, all 4 tools listed, and `list-decisions` and `decisions-for-issue` returned real data (proof: docs/proof/mcp-inspector-production.jpg).
- **Load demo data:** one button builds a full scenario (Jira project, 12 issues, 3 decision pages) in about a minute, and one button removes it.


## Who uses it
- **PMO:** a launch go/no-go tied to epic due dates.
- **Architecture review:** an architecture decision that depends on a vendor ticket not being "Won't Do".
- **Ops and finance:** a budget decision tied to a JQL count of open blockers.

Built for the people who own cross-team decisions (PMO, ops, product), not only developers.

## How it differs
Decision apps on the Marketplace (decision logs, approval workflows, decision timelines) **record** decisions. Tripwire turns a decision's assumptions into checks on live Jira and Confluence data: a broken one turns the decision At risk and opens a Revisit item. It can sit alongside a decision log; it adds watching, not another log.

## How we built it
- **Forge only, no external services.** Data stays in Atlassian: each decision is a Confluence **page property**, so its permissions follow the page; each watched Jira issue gets an **issue property** pointing back, which powers the Jira panel.
- **A pure TypeScript domain core** (evaluation rules, health state machine, validation) behind thin Jira/Confluence adapters. 176 Jest tests, including the permission checks of every resolver.
- **Permissions everywhere:** the register, Rovo and the Jira panel search **as the person** (asUser), so they only list decisions on pages that person can view. Adding an assumption reads its first value as the person too. The hourly check then runs as the app, and the card shows what it observed to everyone who can view the page. Only page editors can change a decision. Adding a Jira tripwire needs create-issue permission in that project. The agent and the panel only count, never describe, decisions on pages you can't view.
- **A scheduled engine** with a saved cursor and time budget so large sites finish across runs. Revisit creation uses a claim in Forge storage so two runs never create two items.
- **Rovo actions** return facts and links only. The agent prompt forbids guessing and handles "not found" explicitly.

## Challenges we ran into
- Making the hourly job resumable within Forge's time limits on large sites.
- Never creating duplicate Revisit items when a manual check and the hourly run overlap.
- Keeping the agent truthful: dates formatted for quoting, explicit `found: false`, restricted decisions reduced to a count.
- A clean-install test on a brand-new site found that new sites start with an "onboarding" space type, which the demo loader didn't list. Fixed before submission.

## Accomplishments that we're proud of
- A complete loop across three products: Confluence decision → Jira change → alert, Revisit item and Rovo answer → owner response that closes the loop.
- Judges get a working scenario in about a minute, on a free site, without a card.
- 176 automated Jest tests, including the permission checks of every resolver.
- Three rounds of independent code and security review, each followed by fixes and a full retest.
- A clean install on a brand-new site, which found and fixed a real bug before submission.
- The MCP server called from an outside client (the open-source MCP Inspector) on production, with OAuth sign-in and real data returned.

## What we learned
Storing data in page and issue properties (instead of an external database) gives permission-correct sharing between Confluence, Jira and Rovo for free.

## What's next for Tripwire
Teamwork Graph signals as tripwires, Slack/Teams notifications through Atlassian automation, and a Marketplace listing.

---

## How it meets the technical requirements
Built entirely on Forge: Confluence macro (UI Kit), Confluence global page, Jira issue panel, scheduled trigger, Forge storage, a `rovo:agent` with four `action` modules, and a `rovo:mcp` server. No egress to external services. Installation link: production environment, distributed for Confluence and Jira.

## Best Agents write-up
The Tripwire agent is useful because the data behind it doesn't exist anywhere else: which decisions rest on which Jira facts, and which of those have broken. Its four actions (`list-decisions`, `explain-decision`, `decisions-for-issue`, `suggest-tripwires`) are reusable by any Rovo agent and are also exposed as an MCP server. They run as the asking user, return only facts and links, and the agent is instructed never to invent decisions, values or people. Tested live with questions about at-risk decisions, issue dependencies (two actions in one answer) and a decision that doesn't exist, which it correctly says it can't find; plus unit tests for every action, including hidden pages.

## Judge setup
See README.md → "Install (judges)" and "Try it in 2 minutes". Rovo is optional: only the agent step needs it. We tested the agent live on our development site; Rovo was not turned on for the clean production test site. To judge the agent without Rovo, see docs/screenshots/rovo-answer.jpg or the video at 0:43–1:01. Judges can also call the same four tools without Rovo, from any MCP client (we used the free MCP Inspector): see skill.md → "Connecting".
