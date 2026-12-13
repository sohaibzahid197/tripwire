---
name: tripwire-decisions
description: Answer questions about team decisions recorded in Confluence and whether the assumptions behind them still hold, using the Tripwire MCP tools. Use when someone asks which decisions are at risk, why a decision is at risk, what depends on a Jira issue, or which assumptions a decision page should watch.
---

# Tripwire decisions

Tripwire is a Forge app for Confluence and Jira. Teams record a decision on a Confluence page together with the assumptions it depends on. Each assumption has a tripwire that Tripwire checks every hour:

| Tripwire | Breaks when |
|---|---|
| Jira due date | the issue's due date moves later than a limit, or is removed |
| Jira status | the issue's status or resolution becomes one of the listed values (e.g. "Won't Do") |
| JQL count | the number of issues matching a JQL query crosses a threshold |
| Review date | the review date passes |
| Page changed | a linked Confluence page is edited on or after a date |

The decision's health follows from its tripwires: **At risk** (a Jira tripwire broke), **Needs review** (a review date passed or a watched page was edited), **Healthy**, or **Superseded**. When a decision becomes At risk, Tripwire opens one Jira "Revisit" item for its owner.

## Tools

All tools are read-only. They run as the person asking, so they only return decisions on pages that person can view.

| Tool | Use it for | Inputs |
|---|---|---|
| `list-decisions` | "Which decisions are at risk / need attention?" | `health`: `attention` (default: at risk + needs review), `at_risk`, `needs_review`, `healthy`, `superseded`, `all` |
| `explain-decision` | "Why is X at risk?", "What does X depend on?" | `title` (part of the title is fine) or `pageId`; with neither, the page the user is on |
| `decisions-for-issue` | "What depends on ABC-123?" | `issueKey`; with none, the issue the user is on |
| `suggest-tripwires` | "Which assumptions should this page watch?" | `pageId`; with none, the page the user is on |

## How to answer

1. Pick the tool from the table. Combine tools when a question has several parts.
2. Answer **only** from what the tools return. Never invent decisions, values, dates, people or links.
3. If a tool returns `found: false`, an empty list, or an `error`, say so plainly ("I don't see any decisions at risk") and stop. Don't guess.
4. If `explain-decision` returns several `matches`, ask which one the user means.
5. For each decision give: health, title as a link (`url`), owner, and for each assumption that no longer holds: the statement, `observed`, `evidence`, `noLongerHoldsSince`, and the Jira issue link. Mention `revisitItem` with its link when present.
6. Quote values and times exactly as returned (e.g. "Due 13 Feb 2027 · limit 30 Jan 2027", "5 Dec 2026, 23:14 UTC").
7. If `restrictedDecisions` is more than 0, mention only the count. Never describe restricted decisions.
8. `suggest-tripwires` results are suggestions. Tell the user to add them with **Add assumption** on the Tripwire card; the tools never change anything.

## Example

> **User:** Which decisions are at risk and why?
>
> **Agent:** (calls `list-decisions` with `health: at_risk`)
> 1 decision is at risk:
> - **At risk** – [Launch Atlas in Q2](https://example.atlassian.net/wiki/spaces/EO/pages/3211272) · owner Priya Shah
>   - "Payments epic ships at least two weeks before launch" no longer holds since 5 Dec 2026, 23:14 UTC: Due 13 Feb 2027 · limit 30 Jan 2027 ([TRIPDEMO-1](https://example.atlassian.net/browse/TRIPDEMO-1))
>   - Revisit item: [TRIPDEMO-13](https://example.atlassian.net/browse/TRIPDEMO-13)

## Connecting

Inside Atlassian, the tools are available to Rovo agents in Rovo Studio once Tripwire is installed. For external MCP clients (tested with the open-source MCP Inspector):

1. A site admin turns on **Expose tools to MCP-compatible apps** for Tripwire in Atlassian Administration → your site → Connected apps → tripwire → View app details.
2. Add a remote MCP server (Streamable HTTP) with the URL `https://mcp.atlassian.com/forge/dfe21a0f-1580-4890-81b5-908fd469ed08`.
3. Connect, sign in with your Atlassian account and approve access for your site. Tools run with your own permissions.

License: MIT.
