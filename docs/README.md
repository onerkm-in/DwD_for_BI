# Documentation Map

This repository separates active project documentation from archived reference material. The full doc network — every file, audience, cross-reference, and update protocol — is consolidated in **[`DOCUMENT_MAP.md`](DOCUMENT_MAP.md)**. Read that first when you need to know where something lives.

## Start here

- [`DOCUMENT_MAP.md`](DOCUMENT_MAP.md) — **canonical doc network**, organised by audience and tier, with cross-link metadata
- [`../README.md`](../README.md) - project overview, setup, packaging, and support/legal links
- [`RELEASE_NOTES.md`](RELEASE_NOTES.md) — customer-facing release log (newest at top)
- [`FEEDBACK_BY_COPILOT.md`](FEEDBACK_BY_COPILOT.md) - latest external review (Copilot + Codex Review #2) and the multi-agent execution prompt
- [`archive/reports/VERIFICATION_REPORT_2026-04-18_spec-gap-audit.md`](./archive/reports/VERIFICATION_REPORT_2026-04-18_spec-gap-audit.md) - prior spec-gap audit kept for historical context

## Active project docs

- [`../HANDOVER.md`](../HANDOVER.md) - LIFO session log; newest sessions at top, with the latest release headline duplicated into a "Session N close" block
- [`../AGENDA.md`](../AGENDA.md) - rolling priority list (Now / Next / Backlog / Shipped)
- [`FEEDBACK_TRACKER.md`](FEEDBACK_TRACKER.md) - status source for every BUG-NNN / IDEA-NNN
- [`PROJECT_MEMORY_DISCOVERY.md`](PROJECT_MEMORY_DISCOVERY.md) - audit + fix-phase memory; resolved/pending list
- [`REPORT_AUTHOR_GUIDE.md`](REPORT_AUTHOR_GUIDE.md) - how report authors configure the visual
- [`MULTI_GENIE_SPACES_SETUP.md`](MULTI_GENIE_SPACES_SETUP.md) - multi-space provisioning + role binding
- [`AI_Gateway_Setup_test_SuperUser.md`](AI_Gateway_Setup_test_SuperUser.md) - Gateway / MCP setup notes
- [`ANALYTICS_KNOWLEDGE_BASE.md`](ANALYTICS_KNOWLEDGE_BASE.md) - DAX/SQL patterns the visual leans on
- [`SETTINGS_COCKPIT_REFACTOR_SCREENING.md`](SETTINGS_COCKPIT_REFACTOR_SCREENING.md) - screening for splitting AI Insights / Chat / generic settings
- [`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md) - local release gate (`scripts/release-check.ps1`) that replaces a CI pipeline
- [`../SOLUTION_BLUEPRINT_V1.md`](../SOLUTION_BLUEPRINT_V1.md) - target solution blueprint
- [`./archive/MICROSOFT_FIRST_WHITEBOARD_REFERENCE.md`](./archive/MICROSOFT_FIRST_WHITEBOARD_REFERENCE.md) - archived whiteboard reference (superseded by `SOLUTION_BLUEPRINT_V1.md`)

## Archived material

- [`archive/README.md`](./archive/README.md) - what was archived and why
- `archive/reference-bundle/genieChatVisual-files/` - superseded design/reference bundle formerly stored under `genieChatVisual/files`
- `archive/reports/VERIFICATION_REPORT_2026-04-18_spec-gap-audit.md` - original spec-gap audit kept for historical context

## Repository hygiene

Generated Power BI caches, webpack reports, and `pbiviz` temp output are intentionally excluded from source control. Proxy feedback logs remain under `outputs/`, which is also git-ignored.
