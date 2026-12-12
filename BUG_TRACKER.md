# Bug tracker

| ID | Sev | Found | Bug | Status |
|---|---|---|---|---|
| B1 | High | M3 live | Text fields kept only the last keystroke (controlled inputs over the UI Kit bridge) | Fixed (`defaultValue`) |
| B2 | Low | M3 live | DatePicker showed a stray "2/18/1993" placeholder | Fixed |
| B3 | Medium | M8 live | Register crashed on the old prototype page's property | Fixed (old format skipped) |
| B4 | Medium | M9 live | Rovo showed owner as "Unknown user" | Fixed (`read:jira-user`) |
| B5 | Medium | M9 live | Rovo: an unmatched title fell back to the current page's decision | Fixed |
| B6 | Medium | M11 live | Page-changed: same-day edits were missed | Fixed ("on or after") |
| B7 | High | M12 review | Baseline read as the app (data leak), see SECURITY_REVIEW S1 | Fixed |
| B8 | High | M12 review | Forged stored property could make the app close any issue, see S2 | Fixed |
| B9 | High | M12 review | A "pending:" Revisit claim never expired, blocking Revisit items forever after a crash | Fixed (claims expire after 10 min) |
| B10 | Medium | M12 perf + review | Hourly run stopped after 20 s and lost its place, so decisions past that point were never checked | Fixed (600 s function, 540 s budget, cursor in storage) |
| B11 | Medium | M12 logs | Install type not detected ("unknown"), so Jira and Confluence both ran the hourly check | Fixed (app context); confirm in next hourly log |
| B12 | Low | M12 logs | Old prototype page counted as an error every hour | Fixed (skipped) |
| B13 | Medium | M12 review | A label or link failure after saving reported an error, so retries added duplicate assumptions | Fixed (best-effort after save) |
| B14 | Medium | M12 review | Editors could make the app create items in projects they can't create in | Fixed (`CREATE_ISSUES` check) |
| B15 | Low | M12 review | Demo loader: a mid-step failure duplicated pages; a timed-out project create was unrecoverable | Fixed |
| B16 | Low | M10 | Remove then reload: Jira keeps TRIPDEMO's key while it's in the trash | Fixed: loader falls back to TRIPDEMO2…9; verified live 13 Dec |
| B17 | High | M13 clean install | On a brand-new site the demo space list is empty: the default space has type "onboarding" and the loader asked only for "global" spaces | Fixed (v2.1.0 production), verified live on a new site |
| B18 | Low | M13 clean install | Register's demo status line keeps the first Revisit key (TRIPDEMO-13) after a later trip creates a new one (TRIPDEMO-14) | Fixed, verified live 13 Dec |
| B19 | Low | Must items | "Decided on" defaulted to the UTC date (12 Dec while it was 13 Dec in PKT) | Fixed (local date), deployed |

Open critical/high: **0**.
