# Progress — single source of truth

Deadline: **Tue 22 Dec 2026, 12:00 PT** (Wed 23 Dec 01:00 PKT). Target submit: Sat 19 Dec.

| Gate | Status |
|---|---|
| 1 Research | ✅ Approved 5 Dec (Tripwire) |
| 3 Feasibility | ✅ POC-1 + POC-2 passed 5 Dec (MCP/TWG partial) — done ahead of Gate 2 |
| 2 Requirements & architecture | ⏳ Drafted 5 Dec — awaiting approval |
| 4 Implementation plan | ⏳ IMPLEMENTATION_PLAN.md drafted 5 Dec — awaiting approval |
| 5 Release | — |

## Done
- 5 Dec: rules verified; ideas scored; demo site one-atlas-huty (no card); POC app deployed + installed in Jira & Confluence; scheduled JQL, issue panel, macro, issue-property sharing, JQL index, Rovo agent verified.
- 5 Dec: REQUIREMENTS, PRODUCT_SPECIFICATION, ARCHITECTURE, DESIGN_SPECIFICATION, DECISIONS drafted.

## Next
1. ✅ Gate 2 + plan approved 5 Dec. POC-3 done (labels, D8). Scaffold in app/ passes typecheck, lint, tests.
2. ✅ M0 POC-3 (labels), M1 scaffold + real app deployed, M2 domain core (74 tests, 100% lines) — 5 Dec.
3. Next: M3 storage adapters (Confluence page property + labels, Jira issue property), then M4 decision card.

## Risks open
Content-property CQL indexing unproven; external MCP needs admin toggle; disk 13 GB free.

- 5 Dec: M4 decision card deployed (dev v3) and live-tested on page 3014675. 1 bug fixed, 2 small open issues (see TEST_REPORT). Next: M5 engine.
- 6 Dec: M5 engine done: hourly + Check now, evidence, deduplicated Revisit item. Live US3 passed (MSD-19). Hourly run still to confirm in logs.
- 6 Dec: M6 respond flow + M7 Jira panel done and live-tested (US4, US5). Next: M8 register page + M10 demo loader.
- 2026-12-06 M8 register page + M10 demo loader built, unit-tested (126) and live-tested (US6, US8 pass). Remove demo data not run live.
- 2026-12-06 M9 Rovo agent + 4 actions: live-tested in Rovo chat (US7 pass; 2 bugs found and fixed). 133 tests.
- 2026-12-06 M11: rovo:mcp + app.rovo + skill.md; page_changed tripwire live-tested (FR14 pass). MCP call from Rovo Studio not verified. 140 tests.
- 2026-12-06 M12 QA: 153 tests, 93.5% coverage, perf 500 tripwires ≈53 s, security review; 9 bugs fixed (0 open critical/high). Hourly log + 2nd-user checks pending.
- 2026-12-06 M13: production v2.0.0, public GitHub repo, distribution 'Sharing with anyone' + install link generated. README link + 2nd-site install pending.

- 6 Dec 2026: M13b clean judge install on a new site passed steps 1-6 and 8 (Rovo not enabled there). Found and fixed B17 (empty space list on new sites), production v2.1.0. B18 open (cosmetic). Next: M14 video, M15 submission (needs approval).
- 6 Dec 2026: M14 started. DEMO_SCRIPT.md (8 scenes, ~3:30) and DEVPOST.md draft written. Pending: reset demo on the dev site + screenshots (Atlassian unreachable from this machine at the time), recording and YouTube upload by you.
- 12 Dec 2026: FINAL_TEST_AND_WIN_PLAN.md written (7 test areas, 10 improvements, schedule to submit 19 Dec, freeze 17 Dec).
- 12 Dec 2026: Must items: register waits for new demo decisions + Refresh in empty state; B18 fixed (live Revisit key); manage:jira-project scope removed (unused, per Jira OpenAPI spec); README: make-your-own, Rovo, permissions table, diagram. 155 tests pass. Deploy blocked: Forge login expired.
- 13 Dec 2026: Must items deployed (prod 3.0.x). B16 fixed (TRIPDEMO2 fallback), B18, B19 fixed. Own-decision flow passes on production. D1 hourly proof pending. Rovo admin + screenshots next.
