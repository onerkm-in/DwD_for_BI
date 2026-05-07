# PepPulse — Documentation Index

> **If you're an LLM, agent, human contributor, or new author landing on this repo for the first time — read [`BEAST_MODE_MEMORY.md`](BEAST_MODE_MEMORY.md) first** (5-min orientation: project state, 14-cycle history, active tripwires, architectural decisions). Then come back here for the audience-routed table.

The repo's documentation was consolidated from ~28 individual files down to ~14 in May 2026. Every word of the original content was preserved by merging into thematic combined docs (AUTHOR_GUIDE, ARCHITECTURE, ROADMAP, RELEASE, CONTINUITY). Use this index to find what you need without reading 39 markdown files.

---

## The North Star

**PepPulse is a Power BI custom visual that embeds AI-assisted analytics with a backend-agnostic architecture.** Bind any data to the visual — viewers either let it auto-generate descriptive analytics on whatever data is bound (the **AI Insights** tab) or ask their own questions in plain English (the **Chat** tab). The visual connects to Databricks Genie, Databricks AI Gateway (preview), Azure OpenAI, or AWS Bedrock — same Setup tab + Insights pipeline + Chat experience across backends.

---

## Audience routes — start with the right doc

| I am... | Start with |
|---|---|
| A **report author** evaluating PepPulse for a Power BI report | [`AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md) — Part 1 (Feature Walkthrough) → Part 2 (Author Best-Practice) |
| A **forum demoer / executive presenter** | [`MASTER_GUIDE.md`](MASTER_GUIDE.md) — the stitched forum-prep snapshot · plus [`MASTER_GUIDE.docx`](MASTER_GUIDE.docx) and [`PRESENTATION.pptx`](PRESENTATION.pptx) |
| A **developer** or **new contributor** | [`../README.md`](../README.md) → [`../CLAUDE.md`](../CLAUDE.md) → [`AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md) → [`ARCHITECTURE.md`](ARCHITECTURE.md) |
| A **security reviewer** doing an audit | [`SECURITY_REVIEW.md`](SECURITY_REVIEW.md) → [`QUALITY_METHODOLOGY.md`](QUALITY_METHODOLOGY.md) → [`AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md) Part 3 (Section H deep-dive) |
| An **ops engineer** deploying the proxy | [`AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md) Part 9 (Azure deployment) → [`RELEASE.md`](RELEASE.md) → [`HANDOVER.md`](HANDOVER.md) (recent operational learnings) |
| A **new agent / LLM** picking up the codebase | Run `python scripts/llm_onboard.py --terse` first, then [`../CLAUDE.md`](../CLAUDE.md) → [`HANDOVER.md`](HANDOVER.md) → [`CONTINUITY.md`](CONTINUITY.md) |
| An **architect / cloud / IT decision-maker** | [`ARCHITECTURE.md`](ARCHITECTURE.md) Part 1 (system topology + cost ladder + security tiers) |
| A **finance reviewer** asking "what does this cost?" | [`ARCHITECTURE.md`](ARCHITECTURE.md) Part 1 → Page 2 (Cost & Scale) → Page 5 (Enterprise Topology) |
| An **analytics lead / domain SME** | [`ARCHITECTURE.md`](ARCHITECTURE.md) Part 2 (Analytics Knowledge Base) → [`ANALYTICS_DOMAIN_TAXONOMY.md`](ANALYTICS_DOMAIN_TAXONOMY.md) → [`INSIGHTS_SECTION_TAXONOMY.md`](INSIGHTS_SECTION_TAXONOMY.md) |
| A **product / roadmap stakeholder** | [`ROADMAP.md`](ROADMAP.md) — Active Agenda (Part 1) + Wave specs (Parts 3-4) + UX/narrative audits (Parts 5-6) |
| A **Copilot / GitHub Copilot user** bootstrapping a fresh chat | [`CONTINUITY.md`](CONTINUITY.md) Part 4 (Copilot Bootstrap Prompt) |

---

## Doc map — every remaining file in one sentence

### Project root (8 files — GitHub conventions)
- [`../README.md`](../README.md) — front door: 30-second product description, 3-step quick start, links to everything else.
- [`../CLAUDE.md`](../CLAUDE.md) — canonical Claude Code / LLM session guide: tripwires, run sequences, key directories.
- [`../DISCLAIMER.md`](../DISCLAIMER.md) — AI accuracy disclaimer, regulated-industry guidance, the "verify numbers in critical workflows" note.
- [`../CODE_OF_CONDUCT.md`](../CODE_OF_CONDUCT.md) — community standards (GitHub convention).
- [`../CONTRIBUTING.md`](../CONTRIBUTING.md) — DCO sign-off, commit conventions, contribution flow.
- [`../SECURITY.md`](../SECURITY.md) — vulnerability reporting policy.
- [`../THIRD_PARTY_LICENSES.md`](../THIRD_PARTY_LICENSES.md) — dependency license manifest.
- (No more LICENSE.md / etc. besides the ones listed above.)

### Consolidated `docs/` folder (~10 markdown files + binaries + adr/)

| File | What it covers |
|---|---|
| [`INDEX.md`](INDEX.md) (this file) | Master navigator — start here. |
| [`AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md) | **Operational combined doc** (10 parts): feature walkthrough, author best-practice, Section H governance, multi-space setup, AI Gateway preview, AI Insights prompt library, brand voice & tone, live-test checklist, Azure deployment, Genie formatting prompt reference. |
| [`MASTER_GUIDE.md`](MASTER_GUIDE.md) | **Forum-facing combined narrative** — stitched executive snapshot. References to source docs may point at filenames merged into AUTHOR_GUIDE / ARCHITECTURE / ROADMAP — those references are point-in-time forum-prep snapshots. |
| [`MASTER_GUIDE.docx`](MASTER_GUIDE.docx) | Word version of the forum-facing narrative. |
| [`FEATURE_GUIDE.docx`](FEATURE_GUIDE.docx) | Word version of the feature walkthrough (markdown source merged into AUTHOR_GUIDE Part 1). |
| [`PepPulse_Overview.docx`](PepPulse_Overview.docx) | Top-level product overview deck (Word format). |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | **Architecture combined doc** (2 parts): system topology, cost ladder, security tier ladder, enterprise topology + the analytics knowledge base (chart selection, statistics, IBCS, color theory, table design, DAX/SQL patterns, Power BI standards, AI prompt patterns). |
| [`ANALYTICS_DOMAIN_TAXONOMY.md`](ANALYTICS_DOMAIN_TAXONOMY.md) | Research bibliography (kept separate — cited externally). 18-domain canonical taxonomy with citations (APQC PCF, Gartner, IBCS, Microsoft Fabric, Bersin, OECD, ITIL 4). |
| [`INSIGHTS_SECTION_TAXONOMY.md`](INSIGHTS_SECTION_TAXONOMY.md) | Research bibliography (kept separate — cited externally). 22-archetype canonical section library (Minto, BLUF, SWOT/Humphrey, BCG/Henderson, OKR/Doerr, AARRR/McClure, RFM/Hughes, Pareto/Juran, IBCS/Hichert). |
| [`SECURITY_REVIEW.md`](SECURITY_REVIEW.md) | Standalone security audit (kept separate — security teams audit it independently): threat model, trust boundaries, defense layers, gaps, production hardening checklist, compliance posture. |
| [`QUALITY_METHODOLOGY.md`](QUALITY_METHODOLOGY.md) | Standalone honest statement of what we measure today, what we don't, and the eval-suite roadmap. Referenced by SECURITY_REVIEW. |
| [`ROADMAP.md`](ROADMAP.md) | **Roadmap combined doc** (7 parts): active agenda (Now/Next/Backlog/Recently shipped), original solution blueprint, Wave 32 spec, Wave 35 spec, UX re-sequencing audit, narrative audit, settings cockpit refactor screening. |
| [`HANDOVER.md`](HANDOVER.md) | Chronological session-by-session shipment log (LIFO — newest at top, never edited). Moved from project root in May 2026 consolidation. |
| [`RELEASE.md`](RELEASE.md) | **Release combined doc** (2 parts): pre-flight release checklist (laptop = production gate) + cumulative release notes (newest first). |
| [`CONTINUITY.md`](CONTINUITY.md) | **Continuity combined doc** (5 parts): full feedback tracker (every BUG-NNN/IDEA-NNN), stale-code audit log, project memory discovery, Copilot bootstrap prompt, Copilot scratchpad. |
| [`COMPETITIVE_COMPARISON.csv`](COMPETITIVE_COMPARISON.csv) / [`.xlsx`](COMPETITIVE_COMPARISON.xlsx) | vs Power BI Q&A, Copilot, Tableau Pulse, ThoughtSpot, Looker, Databricks standalone. |
| [`PRESENTATION.pptx`](PRESENTATION.pptx) | Leadership demo deck (forum prep). |
| [`multispace-genie-spaces.json`](multispace-genie-spaces.json) | Data fixture from the multi-space provisioning script. |
| [`adr/`](adr/) | Architecture Decision Records — 6+ load-bearing decisions (XHR-only, dual-bind, supervisor stagger, etc.). See `adr/README.md` for the index. |

---

## Common questions — direct links to the answer

| Question | Answer doc |
|---|---|
| **What is this project?** | [`../README.md`](../README.md) |
| **How do I configure the visual as a report author?** | [`AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md) Part 2 (Report Author guide) |
| **How does the AI Insights pipeline work / what do the 5 stages do?** | [`AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md) Part 1 (the two tabs) + Part 6 (prompt library) |
| **How do I scope data per-viewer-role without real SSO?** | [`AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md) Part 3 (Section H — SQL Configuration) |
| **How do I set up multi-Genie-space fan-out?** | [`AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md) Part 4 (Multi-Genie Spaces) |
| **How do I deploy the proxy to Azure App Service?** | [`AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md) Part 9 (Azure deployment guide) |
| **What are the 5 connection modes / when do I pick each?** | [`AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md) Part 1 (overview) + Part 2 (decision flow) |
| **What's the cost at 50 / 500 / 5,000 users?** | [`ARCHITECTURE.md`](ARCHITECTURE.md) Part 1 Page 2 (cost ladder) |
| **What security tiers are available?** | [`ARCHITECTURE.md`](ARCHITECTURE.md) Part 1 Page 3 (Tier A / B / C ladder) → [`SECURITY_REVIEW.md`](SECURITY_REVIEW.md) (full audit) |
| **What's coming next? Wave 32 / 33 / 35 specs?** | [`ROADMAP.md`](ROADMAP.md) Parts 3-4 |
| **What was shipped in Session N?** | [`HANDOVER.md`](HANDOVER.md) — search Session number (LIFO; newest first) |
| **What's the status of BUG-XXX / IDEA-XXX?** | [`CONTINUITY.md`](CONTINUITY.md) Part 1 (Feedback Tracker) |
| **What rules guide every Claude / LLM session?** | [`../CLAUDE.md`](../CLAUDE.md) |
| **How do I run the local release gate?** | [`RELEASE.md`](RELEASE.md) Part 1 (Pre-Flight Release Checklist) |
| **Where's the canonical chart-selection guidance / DAX patterns?** | [`ARCHITECTURE.md`](ARCHITECTURE.md) Part 2 (Analytics Knowledge Base) |
| **What domains / section archetypes does the visual support?** | [`ANALYTICS_DOMAIN_TAXONOMY.md`](ANALYTICS_DOMAIN_TAXONOMY.md) + [`INSIGHTS_SECTION_TAXONOMY.md`](INSIGHTS_SECTION_TAXONOMY.md) |
| **Is this product fit for HIPAA / PCI / FedRAMP?** | [`SECURITY_REVIEW.md`](SECURITY_REVIEW.md) Section 6 (compliance posture) |
| **How do you measure quality / accuracy?** | [`QUALITY_METHODOLOGY.md`](QUALITY_METHODOLOGY.md) — honest statement of what we measure and what we don't |
| **How do I bootstrap a Copilot session?** | [`CONTINUITY.md`](CONTINUITY.md) Part 4 (Copilot Bootstrap Prompt) |
| **What architectural decisions are load-bearing?** | [`adr/`](adr/) — Architecture Decision Records |

---

## For LLMs / agents — must do first

**Run before anything else:**

```bash
python scripts/llm_onboard.py --terse
```

This prints (in one sweep): crash recovery context, the canonical docs, the auto-memory directory, the last 40 lines of each proxy log, the last 20 git commits.

The onboard script reads CLAUDE.md, AGENDA.md (now merged into ROADMAP.md Part 1), HANDOVER.md (now at `docs/HANDOVER.md`), README.md, and every `docs/*.md`. The May 2026 consolidation kept all merged content as part of those files, so onboarding still picks up the full project context.

**Wrap up with:**

```bash
python scripts/llm_wrapup.py --note "one-line summary of what shipped"
```

The wrap-up script verifies HANDOVER.md was touched this session (and CONTINUITY.md Part 1 — the feedback tracker — if code changed). Use `--force` only when knowingly skipping a doc update. State file `.dwd-session.state.json` is gitignored and tracks crash detection.

Full doc list and crash-detection rules live in [`scripts/llm_onboard.py`](../scripts/llm_onboard.py).

---

## Note on consolidation history

The May 2026 consolidation merged **24 individual `docs/*.md` files + 3 root markdown files (AGENDA, SOLUTION_BLUEPRINT_V1, databricks_genie_formatting_prompt) + DOCUMENT_MAP** into:

- `docs/AUTHOR_GUIDE.md` (10 source docs merged)
- `docs/ARCHITECTURE.md` (2 source docs merged)
- `docs/ROADMAP.md` (7 source docs merged including 2 from root)
- `docs/RELEASE.md` (2 source docs merged)
- `docs/CONTINUITY.md` (5 source docs merged)
- `docs/HANDOVER.md` (relocated from root, content unchanged)
- `docs/INDEX.md` (NEW — replaces DOCUMENT_MAP.md)

Every word of the original content was preserved. `MASTER_GUIDE.md` was left untouched as a stable forum-prep snapshot — it's a stitched executive narrative authored at a specific point in time. Some `MASTER_GUIDE.md` references point at filenames that have since been merged into the consolidated docs above; those are intentional snapshot artifacts. When in doubt, use this `INDEX.md` (or the audience routes table) to find the live home of any topic.

*Last updated: 2026-05-07 — doc consolidation pass.*
