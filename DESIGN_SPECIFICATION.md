# Tripwire — Design Specification

Gate 2 draft, 5 Dec 2026.

## 1. Brand
- **Name:** Tripwire. **Tagline:** "Decisions that tell you when they stop being true."
- **Personality:** calm, factual, quietly vigilant. It reports evidence; it never nags or guesses.
- **Voice rules:** short sentences, numbers and dates over adjectives ("Due date moved 28 Jan → 14 Feb"), never "AI", never blame ("This assumption no longer holds", not "You missed…").
- **Mark:** a thin horizontal line with a small notch — a tripwire — used as app icon (simple SVG, works at 16 px). No mascot.

## 2. Visual direction
Native Atlassian. UI Kit components and Atlassian Design System tokens only, so it looks like part of Confluence/Jira and supports light/dark automatically. Distinctiveness comes from **one signature element**: the *assumption line* — each assumption is a row with a horizontal track showing the current value relative to its limit (a marker approaching or crossing a notch). Everything else is quiet.

## 3. Typography & colour
- Type: Atlassian default (system stack via ADS). Headings `Heading size small/medium`; numbers in `Text` with tabular weight where available.
- Colour (ADS semantic tokens only):
  | Meaning | Token family | Always paired with |
  |---|---|---|
  | Healthy / OK | `color.text.success`, `Lozenge appearance="success"` | "Healthy" text + check icon |
  | At risk / Tripped | `danger` | "At risk" text + warning icon |
  | Needs review | `warning` (`moved`) | "Needs review" + clock icon |
  | Unknown | `subtle`/`default` | "Can't check" + question icon |
  | Superseded | `removed`/neutral | "Superseded" + link |
- No custom hex colours.

## 4. Navigation
- Confluence: macro on any page; global page "Tripwire" in Apps menu → register; admin settings page.
- Jira: issue panel "Tripwire" (opened from the issue's app actions) + **issue glance** showing "2 decisions" so dependents are visible without opening.
- Every decision reference links to its Confluence page; every issue reference links to Jira.

## 5. Screens

### S1 — Decision card (macro, view mode)
```
┌──────────────────────────────────────────────────────────────┐
│ ⚠ AT RISK   Launch Atlas in Q2                               │
│ Owner Priya Shah · Decided 12 Sep 2026 · Checked 10:02 ↻     │
│──────────────────────────────────────────────────────────────│
│ ASSUMPTIONS (1 of 3 no longer holds)                         │
│ ⚠ Payments epic ships by 1 Feb                MSD-12         │
│   ─────────────|────●     Due 14 Feb · limit 1 Feb           │
│   Tripped 3 Dec 10:02 — due date moved 28 Jan → 14 Feb       │
│ ✓ Fewer than 20 open P1 bugs                  JQL            │
│   ──●──────────|           7 open · limit 20                 │
│ ✓ Vendor contract signed                      MSD-30         │
│   Status: In Progress · trips on Won't Do / Cancelled        │
│──────────────────────────────────────────────────────────────│
│ Revisit item MSD-88 assigned to Priya                        │
│ [Reaffirm…] [Revise] [Supersede…]          [+ Add assumption]│
│ ▸ History (6)                                                │
└──────────────────────────────────────────────────────────────┘
```
- Healthy state: green lozenge, no action row except "Add assumption" and "Check now".
- Assumption line: rendered with UI Kit `ProgressBar`/inline SVG via `Image`? → **Decision:** UI Kit has no free-form SVG; use `ProgressBar` (value = observed/limit, capped) + text. If insufficient, switch the macro to Custom UI for this one element (decided at build, Day 7).

### S2 — Decision editor (macro edit mode / modal)
Fields: Title (required), Owner (UserPicker, default me), Decided on (DatePicker). Assumptions list with "Add assumption" → S3.

### S3 — Add assumption (modal)
1. "What must stay true?" (TextArea, e.g. "Payments epic ships by 1 Feb").
2. "How do we check it?" — RadioGroup: *A Jira issue's date* / *A Jira issue's status* / *A count of Jira issues (JQL)* / *A review date*.
3. Parameters per type (issue key with live lookup showing summary; field select; DatePicker; JQL TextArea + operator Select + number).
4. **Live preview:** "Right now: due 28 Jan → OK". Save disabled until preview succeeds.

### S4 — Respond (modal)
Reaffirm: required note ("Why does the decision still stand?"), optional new limit per tripped tripwire. Supersede: link to new decision page (page picker / URL). Confirm buttons state the effect ("Reaffirm and mark healthy").

### S5 — Register (global page)
Header: counts as filter tabs — All 12 · At risk 2 · Needs review 1 · Healthy 9 · Can't check 1.
DynamicTable: Health · Decision (link) · Owner · Space · Assumptions (e.g. "1/3 tripped") · Last checked. Default sort: At risk → Needs review → Healthy, then oldest check. Filters: owner, space. Pagination 25.
Empty: "No decisions are being watched yet. Add the Tripwire macro to any decision page." + admin "Load demo data".

### S6 — Jira issue panel + glance
Glance: "Tripwire · 1 decision at risk". Panel:
```
Decisions that depend on MSD-12
⚠ Launch Atlas in Q2 — At risk
  Assumption: "Payments epic ships by 1 Feb" (due date ≤ 1 Feb)
  Current due date 14 Feb → tripped 3 Dec
+ 1 restricted decision you can't view
```

### S7 — Settings (Confluence admin)
How checking works (hourly; last run time/result), "Load demo data" (creates Jira project TRIPDEMO + space page), "Remove demo data". Clear explanation of what will be created before confirming.

### S8 — Rovo agent
Name "Tripwire", conversation starters: "Which decisions are at risk?", "What depends on this issue?", "Explain the evidence for this decision", "Suggest tripwires for this page". Answers: bullet facts + links, always cite observed values and times, say "I don't see any" rather than guessing.

## 6. Loading / error / empty
Skeleton `Text` placeholders sized like content; inline `SectionMessage` for errors with a retry; never blank panels. Exact copy lives in `src/frontend/copy.ts`.

## 7. Responsive
Macro and panels render in Atlassian containers of varying width; layouts use `Stack`/`Inline` with wrapping; tables collapse secondary columns (Space, Last checked) under 600 px.

## 8. Accessibility checklist
Labels on every field; error text linked to field; lozenges include text; focus returns to trigger after modal close; tab order logical; no information only in colour or only in the progress bar (always paired text).

## 9. Demo scenario (fictional, built by demo loader)
Company "Northwind Labs" (fictional). Decision 1 "Launch Atlas in Q2" (3 assumptions, 1 trips during demo). Decision 2 "Use one vendor for support tooling" (healthy). Decision 3 "Defer SOC 2 audit to Q3" (review date passed → Needs review). Jira project TRIPDEMO with ~12 issues.
