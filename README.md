# Tripwire

**Decisions that warn you when the assumptions behind them stop being true.**

**Demo video (1:46):** https://youtu.be/JQdGBzYvWqI

Teams make decisions in Confluence based on assumptions like "the payments epic ships by 1 Feb" or "we'll have fewer than 5 open blockers". Then the world moves: a due date slips in Jira, a dependency gets cancelled. Nobody goes back to the decision.

It is built for product leads, engineering managers and PMO/ops teams who record decisions in Confluence and track the work in Jira. Tripwire watches those assumptions. When one breaks:
- the decision turns **At risk** on its Confluence page, with the evidence;
- its owner gets a **Revisit** work item in Jira;
- anyone can ask Rovo **"Which decisions are at risk and why?"**

Built on Atlassian Forge for Confluence, Jira and Rovo. No external services and no data leaves Atlassian.

## Features

- **Decision card** (Confluence macro): records the title, owner, decision date, and the assumptions the decision depends on. Each assumption shows "Holds / No longer holds / Can't check", the current value, and what it was when added.
- **Five kinds of assumption:**

  | Kind | Breaks when |
  |---|---|
  | Jira issue due date | the due date moves later than a limit (or is removed) |
  | Jira issue status | the status/resolution becomes e.g. "Won't Do" |
  | JQL count | a count crosses a threshold (e.g. more than 5 open blockers) |
  | Review date | the date passes |
  | Confluence page changed | a page the decision relies on is edited |

- **Hourly checks**, plus **Check now** on the card.
- **One Revisit item** per at-risk decision, assigned to the owner and linked to the issues that broke (a stored claim prevents duplicates).
- **Respond:** the owner reaffirms (optionally with new limits), revises or supersedes the decision, with a required note. This closes the Revisit item with that note.
- **Jira issue panel:** shows which decisions depend on the issue.
- **Register** (Confluence → Apps → Tripwire): every decision, at-risk ones first, with filters.
- **Rovo agent "Tripwire"**, with four read-only actions. These are also exposed as an **MCP server**; see [`skill.md`](skill.md).
- **Load demo data:** builds a complete example scenario in about a minute.
- **Permissions respected everywhere:**
  - the register, Rovo and the Jira panel only list decisions on pages you can view (hourly checks run as the app; see Permissions);
  - only page editors can change a decision;
  - the Rovo agent never invents data.

## Install (judges)

Before you start:
- Confluence **and** Jira on the same Cloud site (free is fine, no card needed).
- You are a site admin (**Load demo data** only appears for admins).
- Rovo is optional. Only step 7 needs it.
- If an install fails, retry it once.

1. Open the **[installation link](https://developer.atlassian.com/console/install/dfe21a0f-1580-4890-81b5-908fd469ed08?signature=AYABeB3Ol%2BYBwS5owi48%2BjP6E60AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB5tAoKXR7lS1BaLU7NxWs4gAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDEis4bfirsdO5u07yQIBEIA7FPMUbDA9qXdPtGJAfQjgIJSEHy%2BpYg2s4FWEvpSPpFeLc0K8yojX5zZWp6hatShJMaDgNTEhF08ic1gAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGe8Mm1vDb%2BI6RqKMF5ZjQnAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM8Z%2BU%2FBemQ6dxSTxLAgEQgDtQ7miCYY%2BB5W6aQfO%2BWhs5FUcL3tNwSPXYoNZCx2IulIZGKlIY78vDhQ3rLmWApMR0Sp6mJ2yhY1BOMwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEATKslLA5BihAmZeKanS8WcYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxyg4UEYC3umQfQSmECARCAO1MMBT%2BDjSGv9V%2F2uFom8H%2BXhWmcBimQchiNIwWWqWkDvfIWbvnwYfFfLBqsPdQBZfGh2n46QWc8Bn8pAgAAAAAMAAAQAAAAAAAAAAAAAAAAAB49%2Fcjgv7xwa9AKC5ZWLGH%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKNpTBTGyiufO79mgrGwC5KObUDU0fjqnh%2B4lisOvAYUE%2BG37N8JNBv65q5MqWRpeDJQJC4FGz4mzMwma0oV0FO4vc%3D&product=confluence&product=jira)**.
2. Install Tripwire in **Confluence** and in **Jira** on the same site, then accept the permissions.

## Try it in 2 minutes (judges)

1. In Confluence, open **Apps → Tripwire**.
2. Under **Demo data**, choose a space, click **Load demo data**, then **Load**. In about a minute you get:
   - a Jira project **TRIPDEMO** with 12 issues (if you loaded the demo before, the key may be TRIPDEMO2, TRIPDEMO3 and so on; use that key below);
   - three decision pages:
     - "Launch Atlas in Q2" is **At risk** (the payments epic's due date moved past its limit) and has a **Revisit** item;
     - "Use one vendor for support tooling" is **Healthy**;
     - "Defer SOC 2 audit to Q3" is **Needs review**.
3. The register lists all three, At risk first. (New pages take a few seconds to reach search; the register waits for them.)
4. Open **Launch Atlas in Q2**. The card shows which assumption no longer holds and why. Click **Respond**, choose **Reaffirm**, set a new limit, write a note and save. The decision turns Healthy, and the Revisit item gets your note and moves to Done.
5. In Jira, open **TRIPDEMO-1** and choose **Tripwire** from the issue's app actions. The panel lists the decisions that depend on this issue.
6. Open TRIPDEMO-2 ("Atlas mobile onboarding flow"), set its due date more than 3 weeks later, then click **Check now** on **Launch Atlas in Q2**. It turns At risk within seconds and a Revisit item is created.
7. (Optional, needs Rovo) Open **Ask Rovo**, type `@Tripwire`, and ask *"Which decisions are at risk and why?"* or *"What depends on TRIPDEMO-1?"*
8. To clean up, go to **Apps → Tripwire → Remove demo data**. This moves the pages and the project to the trash.

## Make your own decision (2 more minutes)

The demo is only a starting point. Any page can hold a decision:

1. Create a Confluence page, type `/Tripwire` and click **Tripwire decision** in the menu. Publish the page.
2. Click **Record decision**, enter a title (owner and date are filled in), then **Save decision**.
3. Click **Add assumption**. Write the assumption in plain words, choose a check (Jira due date, Jira status, JQL count, review date, or page changed) and fill it in. The card shows the current value before you save.
4. Click **Check now**. Every assumption shows Holds, No longer holds or Can't check.
5. Change the Jira issue (move its due date past the limit, or move it to a status you listed) and click **Check now** again. The decision turns At risk and a Revisit item is created.

## Screenshots

All from the demo data on our test site, 13 Dec 2026 (also in the video).

| | |
|---|---|
| ![Decision card: one assumption no longer holds](docs/screenshots/at-risk-card.jpg) The decision card: the payments epic is due after its limit, so the decision is At risk and a Revisit item exists. | ![Register](docs/screenshots/register.jpg) The register: every decision on the site, at risk first. |
| ![Jira panel](docs/screenshots/jira-panel.jpg) In Jira: which decisions depend on this issue. | ![Rovo answer](docs/screenshots/rovo-answer.jpg) The Rovo agent answers from real checks, with links. |
| ![Respond](docs/screenshots/respond.jpg) The owner responds: reaffirm with a new limit and a note. | ![Healthy again](docs/screenshots/healthy-again.jpg) Healthy again; the note and the closed Revisit item are in the history. |

## Rovo

The agent needs Rovo turned on for the site (an org admin does this in Atlassian Administration; see Atlassian's Rovo docs). Without Rovo, everything else in Tripwire works. Two answers from live tests, shortened:

> **Which decisions are at risk and why?**
> There is 1 decision at risk: **Decision: Launch Atlas in Q2 (demo)**, owner Sohaib Zahid. Assumption "Payments epic ships at least two weeks before launch". Observed: "Due 13 Feb 2027 · limit 30 Jan 2027". Limit: "30 Jan 2027". Stopped holding: "5 Dec 2026, 23:14 UTC". Jira issue: TRIPDEMO-1: Payments epic: card checkout for Atlas. Revisit item: TRIPDEMO-13: Revisit: Launch Atlas in Q2.
>
> (Recorded on our test site on 13 Dec 2026; see the screenshot above. Dates depend on the day you load the demo.)
>
> **Explain "Move HQ to Mars"**
> I don't see any decision titled "Move HQ to Mars" that you have permission to view.

## Permissions Tripwire asks for

| Permission | Why |
|---|---|
| Read and write Jira work, read Jira users | Read the issues an assumption watches; create the Revisit item; comment and close it; store links on issues; show owner names |
| Manage Jira configuration | **Only** for *Load demo data* and *Remove demo data*, which create and delete the TRIPDEMO project (Jira requires this scope for that). Normal use never changes Jira settings |
| Read and write Confluence pages, properties and labels; search | Store the decision on its page; find decisions for the register |
| Read Confluence permissions and summaries | Show each person only decisions on pages they can view |
| Delete Confluence pages | **Only** for *Remove demo data* (moves the demo pages to the trash) |
| App storage | The hourly check's progress and demo-data state |

No data leaves Atlassian: Tripwire has no external egress.

**Who sees what.** The register, the Rovo agent and the Jira panel search as the person using them, so they only list decisions on pages that person can view (others appear only as a count). When an editor adds an assumption, its first value is read as that editor, who must be able to see the Jira issue or page. After that, the hourly check runs as the app, and the card shows the observed values (for example a due date or a JQL count) to everyone who can view the decision page. Only page editors can add assumptions or click **Check now**. The Revisit item in Jira repeats the broken assumption and a link back to the page.

## How it works

```mermaid
flowchart LR
  P[Confluence page<br/>decision card] -- page property --> D[(Decision +<br/>assumptions)]
  D -- issue property --> J[Jira issues<br/>panel]
  E[Hourly check /<br/>Check now] --> D
  E -- reads --> J
  E -- At risk --> R[Revisit item<br/>in Jira]
  A[Rovo agent /<br/>MCP] -- as the user --> D
```

- Each decision is stored as a Confluence **page property**, so permissions follow the page. Pages are found through labels (`tripwire-decision`, `tripwire-at-risk`, …).
- Each Jira issue a decision watches has an **issue property** that points back to the decision. This powers the Jira panel.
- A pure TypeScript domain core (evaluation and health rules) sits behind thin Jira/Confluence adapters. The register, Rovo and the Jira panel search as the person; hourly checks run as the app.

See [ARCHITECTURE.md](ARCHITECTURE.md), [SECURITY_REVIEW.md](SECURITY_REVIEW.md) and [TEST_REPORT.md](TEST_REPORT.md).

## Develop

```bash
cd app
npm install
npm run check          # typecheck + lint + 176 Jest tests
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product confluence
forge install -e development --site <your-site>.atlassian.net --product jira
```

## License

MIT. See [LICENSE](LICENSE). Privacy: [PRIVACY.md](PRIVACY.md) · Terms: [TERMS.md](TERMS.md) · Support: [GitHub issues](https://github.com/sohaibzahid197/tripwire/issues).
