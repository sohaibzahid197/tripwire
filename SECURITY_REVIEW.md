# Security review — Tripwire (M12, 2026-12-06)

Method: an independent code review (a separate agent reading the code fresh), a manual review of every resolver and Rovo action, `npm audit`, and checking scopes against need.

## Trust model
- Decisions are stored in the Confluence page property `tripwire_decision`. **Page editors can write that property directly through the REST API**, so the app treats it as untrusted input.
- People who can view a page may read its decision. Only people who can edit the page may run **Check now** or change it. Only people who can edit the page may change it (`requireView` / `requireEdit`; the page id comes from the Forge context, never the payload).
- Lists shown to a person (register, Rovo, Jira panel) are searched or checked **as that person**. Decisions on pages they can't view appear only as a count ("restricted").
- The Jira issue property `tripwire-links` (readable by anyone who can see the issue) holds only ids: decision id, page id and assumption ids. Titles and health are read from the page after a `canViewPage` check (fixed in review round 2).
- `manage:jira-configuration` and `delete:page:confluence` are used only by **Load demo data** and **Remove demo data**. Those calls run as the user (`asUser`) and only for site admins.
- **Known limit (review round 1, 13 Dec 2026):** the hourly check and **Check now** run as the app. The values they observe (due date, status, JQL count, page title and version) are stored on the decision and shown to every viewer of the page, and the Revisit item repeats them in Jira. The first value of every assumption is read as the editor who adds it, and only editors can add assumptions or run **Check now** (fixed in this round: it used to need only view access). An editor who later loses access to an issue keeps seeing its observed value on the card. Re-checking as each viewer is not possible from a scheduled trigger.
- The hourly engine reads Jira as the app. A tripwire's target was checked against the editor's own permissions when it was added (below).
- **Fixed in review round 3:** each issue, JQL query and page an assumption reads is recorded in app storage (`targets:<pageId>`, which page editors can't write) when someone adds it through Tripwire with their own access checked. The hourly run and **Check now** read only recorded targets. An assumption written straight into the page property shows "Can't check" and is never read as the app. Decisions from before this check are recorded on their first run.
- **Known limit (review round 3):** a JQL-count assumption counts with the app's access on each hourly run. An editor who can see some issues could change the JQL many times to learn counts about issues they can't see (each change is logged in the decision history with their name). Running the count as each editor offline is not supported by a scheduled trigger.

## Findings and status
| # | Severity | Finding | Status |
|---|---|---|---|
| S1 | High | Adding an assumption read the baseline as the app, so a JQL count or page tripwire could reveal Jira or Confluence data the editor can't see | **Fixed.** The baseline is read with `asUser()`; page tripwires require `canViewPage(asUser)`; issue tripwires require the editor to see the issue |
| S2 | High | The stored property was trusted: a forged `revisitIssueKey` made the app comment on and close any Jira issue; forged issue keys reached JQL | **Fixed.** `sanitizeDecision` re-validates every stored decision (format, issue-key regex, claim format) and drops invalid tripwires. Revisit keys the app created are recorded in Forge storage, and only those keys are ever commented on or closed |
| S3 | Medium | Revisit items were created as the app in the project of any issue the editor could see | **Fixed.** Adding an issue tripwire requires the editor's `CREATE_ISSUES` permission in that project |
| S4 | Low | The Rovo display-name cache is module-level | Accepted: it holds names only, which every Rovo user on the site can see anyway |
| S5 | Info | Injection: all REST paths use Forge's `route` tag (escaped); CQL uses fixed labels only; JQL from users is sent as a JSON body to Jira's search (Jira parses and permission-filters it) | OK |
| S6 | Info | Logs: errors log only error names and codes, never page content, JQL or personal data | OK |

## Dependencies (`npm audit --omit=dev`)
- `npm audit fix` applied (glob, minimatch).
- Remaining: `prosemirror-view` <1.42.3 (high; XSS in **paste handling**), pulled in through `@forge/react` → `@atlaskit/*`. The fix needs a breaking `--force` downgrade of `@forge/react`.
- **Assessment:** not exploitable in Tripwire. The app never runs a ProseMirror editor: UI Kit native render displays our components inside Atlassian's own host, and no Tripwire code imports ProseMirror. Re-check when `@forge/react` updates.

## Scopes (all used)
- Confluence: page read/write, properties, labels, search, permission check, space read, page delete (demo removal only).
- Jira: work read/write, user read (owner names in Rovo answers), project manage (demo project create/delete only).
- `storage:app`.
- No egress, no external services, no LLM calls of our own.

## Not yet verified (needs a second user)
- Restricted page with a second user (panel and Rovo show only a count).
- A non-editor gets "Only people who can edit…".

Both are covered by unit tests only.
