# Decisions log

| # | Date | Decision | Why | Evidence |
|---|---|---|---|---|
| D1 | 5 Dec | Build **Tripwire** (not Obligo/SignalForge) | Clear Marketplace gap; deterministic; strong demo | research/GATE1_REPORT.md |
| D2 | 5 Dec | No card anywhere; no Forge LLM, no paid APIs | Sohaib's top rule | Memory + pricing page |
| D3 | 5 Dec | Account the project Atlassian account, GitHub sohaibzahid197, site one-atlas-huty | Keep separate from other hackathon | `forge whoami` |
| D4 | 5 Dec | Project root `Desktop/Sohaibs/Hackthons/codegeist/tripwire/` | Reuse existing Codegeist folder; Obligo untouched | — |
| D5 | 5 Dec | Data on Atlassian objects: Confluence content property (source of truth) + Jira issue property (mirror) | KVS is per-install (POC-1); Rovo from Jira reads Jira KVS (POC-2) | TECHNICAL_FEASIBILITY.md |
| D6 | 5 Dec | UI Kit first; Custom UI only for the assumption line if needed | Native look, accessibility, speed | — |
| D7 | 5 Dec | Category Business Teams; bonus Best Agents | Less crowded; Rovo proven | POC-2 |
| D8 | 5 Dec | Find decisions by Confluence labels; keep data in page property `tripwire_decision` | Indexed content-property CQL alias failed in POC-3; labels work (≈1 min lag) | TECHNICAL_FEASIBILITY.md POC-3 |
