# Tripwire

**Decisions that warn you when the assumptions behind them stop being true.**

Teams make decisions in Confluence based on assumptions like "the payments epic ships by 1 Feb" or "we'll have fewer than 5 open blockers". Then the world moves: a due date slips in Jira, a dependency gets cancelled. Nobody goes back to the decision.

Tripwire watches those assumptions. When one breaks:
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
- **One Revisit item** per at-risk decision, assigned to the owner and linked to the issues that broke. It's never duplicated.
- **Respond:** the owner reaffirms (optionally with new limits), revises or supersedes the decision, with a required note. This closes the Revisit item with that note.
- **Jira issue panel:** shows which decisions depend on the issue.
- **Register** (Confluence → Apps → Tripwire): every decision, at-risk ones first, with filters.
- **Rovo agent "Tripwire"**, with four read-only actions. These are also exposed as an **MCP server**; see [`skill.md`](skill.md).
- **Load demo data:** builds a complete example scenario in about a minute.
- **Permissions respected everywhere:**
  - people only see decisions on pages they can view;
  - only page editors can change a decision;
  - the Rovo agent never invents data.

## Install (judges)

You need a Confluence + Jira Cloud site where you are an admin. A free site works, and no card is needed. Rovo must be enabled to try the agent.

1. Open the **[installation link](https://developer.atlassian.com/console/install/dfe21a0f-1580-4890-81b5-908fd469ed08?signature=AYABeB3Ol%2BYBwS5owi48%2BjP6E60AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB5tAoKXR7lS1BaLU7NxWs4gAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDEis4bfirsdO5u07yQIBEIA7FPMUbDA9qXdPtGJAfQjgIJSEHy%2BpYg2s4FWEvpSPpFeLc0K8yojX5zZWp6hatShJMaDgNTEhF08ic1gAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGe8Mm1vDb%2BI6RqKMF5ZjQnAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM8Z%2BU%2FBemQ6dxSTxLAgEQgDtQ7miCYY%2BB5W6aQfO%2BWhs5FUcL3tNwSPXYoNZCx2IulIZGKlIY78vDhQ3rLmWApMR0Sp6mJ2yhY1BOMwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEATKslLA5BihAmZeKanS8WcYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxyg4UEYC3umQfQSmECARCAO1MMBT%2BDjSGv9V%2F2uFom8H%2BXhWmcBimQchiNIwWWqWkDvfIWbvnwYfFfLBqsPdQBZfGh2n46QWc8Bn8pAgAAAAAMAAAQAAAAAAAAAAAAAAAAAB49%2Fcjgv7xwa9AKC5ZWLGH%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKNpTBTGyiufO79mgrGwC5KObUDU0fjqnh%2B4lisOvAYUE%2BG37N8JNBv65q5MqWRpeDJQJC4FGz4mzMwma0oV0FO4vc%3D&product=confluence&product=jira)**.
2. Install Tripwire in **Confluence** and in **Jira** on the same site, then accept the permissions.

## Try it in 2 minutes (judges)

1. In Confluence, open **Apps → Tripwire**.
2. Under **Demo data**, choose a space, click **Load demo data**, then **Load**. In about a minute you get:
   - a Jira project **TRIPDEMO** with 12 issues;
   - three decision pages:
     - "Launch Atlas in Q2" is **At risk** (the payments epic's due date moved past its limit) and has a **Revisit** item;
     - "Use one vendor for support tooling" is **Healthy**;
     - "Defer SOC 2 audit to Q3" is **Needs review**.
3. Click **Refresh**: the register lists all three with At risk first. The new pages take a few seconds to show up in search.
4. Open **Launch Atlas in Q2**. The card shows which assumption no longer holds and why. Click **Respond**, choose **Reaffirm**, set a new limit, write a note and save. The decision turns Healthy, and the Revisit item gets your note and moves to Done.
5. In Jira, open **TRIPDEMO-1** and choose **Tripwire** from the issue's app actions. The panel lists the decisions that depend on this issue.
6. Change TRIPDEMO-2's due date to a later date than its limit, then click **Check now** on the decision page. It turns At risk within seconds.
7. Open **Ask Rovo**, type `@Tripwire`, and ask *"Which decisions are at risk and why?"* or *"What depends on TRIPDEMO-1?"*
8. To clean up, go to **Apps → Tripwire → Remove demo data**. This moves the pages and the project to the trash.

## How it works

- Each decision is stored as a Confluence **page property**, so permissions follow the page. Pages are found through labels (`tripwire-decision`, `tripwire-at-risk`, …).
- Each Jira issue a decision watches has an **issue property** that points back to the decision. This powers the Jira panel.
- A pure TypeScript domain core (evaluation and health rules) sits behind thin Jira/Confluence adapters. Everything shown to a person is fetched as that person.

See [ARCHITECTURE.md](ARCHITECTURE.md), [SECURITY_REVIEW.md](SECURITY_REVIEW.md) and [TEST_REPORT.md](TEST_REPORT.md).

## Develop

```bash
cd app
npm install
npm run check          # typecheck + lint + 150+ Jest tests
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product confluence
forge install -e development --site <your-site>.atlassian.net --product jira
```

## License

MIT. See [LICENSE](LICENSE). Privacy: [PRIVACY.md](PRIVACY.md) · Terms: [TERMS.md](TERMS.md) · Support: [GitHub issues](https://github.com/sohaibzahid197/tripwire/issues).
