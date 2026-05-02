# Document Network Map

> **Purpose** — Single canonical index of every document in the repo, organised by audience and purpose, with cross-link metadata. Read this when you want to know "where does X live and what other docs reference it?"
>
> **Updated**: 2026-05-02 (Session 53 — doc-graph consolidation: `docs/README.md` removed (redundant with this file); `docs/AI_Gateway_Setup_test_SuperUser.md` + `docs/GATEWAY_MCP_GAP.md` merged into `docs/GATEWAY_MCP.md`; `docs/FEEDBACK_BY_COPILOT.md` untracked from repo).

---

## Quick lookup — by question

| Question | Read this |
|---|---|
| What is this project? | [`README.md`](../README.md) |
| What's been built / fixed / changed across sessions? | [`HANDOVER.md`](../HANDOVER.md) (LIFO; newest at top) |
| What's queued / in-flight / parked? | [`AGENDA.md`](../AGENDA.md) |
| What public-facing changes shipped per release? | [`docs/RELEASE_NOTES.md`](RELEASE_NOTES.md) |
| Every BUG-NNN / IDEA-NNN with status? | [`docs/FEEDBACK_TRACKER.md`](FEEDBACK_TRACKER.md) |
| How does an author configure the visual? | [`docs/REPORT_AUTHOR_GUIDE.md`](REPORT_AUTHOR_GUIDE.md) |
| What rules guide every Claude session? | [`CLAUDE.md`](../CLAUDE.md) |
| What was learned during the audit/discovery phase? | [`docs/PROJECT_MEMORY_DISCOVERY.md`](PROJECT_MEMORY_DISCOVERY.md) |
| Multi-Genie-space provisioning? | [`docs/MULTI_GENIE_SPACES_SETUP.md`](MULTI_GENIE_SPACES_SETUP.md) |
| Gateway / MCP setup + implementation gap? | [`docs/GATEWAY_MCP.md`](GATEWAY_MCP.md) |
| Analytics best-practice rules injected into prompts? | [`docs/ANALYTICS_KNOWLEDGE_BASE.md`](ANALYTICS_KNOWLEDGE_BASE.md) |
| Settings cockpit refactor screening (IDEA-038)? | [`docs/SETTINGS_COCKPIT_REFACTOR_SCREENING.md`](SETTINGS_COCKPIT_REFACTOR_SCREENING.md) |
| Local release gate (laptop = production)? | [`docs/RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md) |
| Architecture decisions (XHR-only, dual-bind, supervisor stagger…)? | [`docs/adr/`](adr/) |

---

## Network diagram — by category

```
                           ┌─────────────────────────┐
                           │      README.md          │
                           │    (project entry)      │
                           └────────────┬────────────┘
                                        │
                ┌───────────────────────┼───────────────────────┐
                │                       │                       │
        ┌───────▼──────┐         ┌──────▼─────┐         ┌──────▼──────┐
        │  AGENDA.md   │         │ CLAUDE.md  │         │  HANDOVER   │
        │ (priorities) │         │ (LLM rules)│         │  .md (log)  │
        └───────┬──────┘         └──────┬─────┘         └──────┬──────┘
                │                       │                       │
                │      ┌────────────────┼────────────────┐      │
                ▼      ▼                ▼                ▼      ▼
        ┌──────────────────┐   ┌─────────────────┐   ┌───────────────┐
        │ FEEDBACK_TRACKER │   │ AI_INSIGHTS     │   │ RELEASE_NOTES │
        │ (BUG/IDEA index) │   │ _DESIGN_*       │   │ (public log)  │
        └────────┬─────────┘   │ (image briefs)  │   └───────────────┘
                 │             └────────┬────────┘
                 │                      │
                 ▼                      ▼
        ┌────────────────┐    ┌──────────────────┐
        │ PROJECT_MEMORY │    │ Generated_*/     │
        │ _DISCOVERY     │    │ (mockups + KB)   │
        │ (audit)        │    └──────────────────┘
        └────────────────┘
                 │
                 ▼
        ┌──────────────────────────────────────────┐
        │ AUTHOR + OPS GUIDES                      │
        │  · REPORT_AUTHOR_GUIDE.md                │
        │  · MULTI_GENIE_SPACES_SETUP.md           │
        │  · GATEWAY_MCP.md                        │
        │  · ANALYTICS_KNOWLEDGE_BASE.md           │
        │  · SETTINGS_COCKPIT_REFACTOR_SCREENING   │
        │  · RELEASE_CHECKLIST.md                  │
        └──────────────────────────────────────────┘
```

---

## Doc-by-doc cross-references

### Tier 1 — root-level canonical (read first by every LLM session)

| Doc | Audience | Updated by | Cross-references |
|---|---|---|---|
| [`README.md`](../README.md) | Everyone | Maintainer when feature lands | → `docs/DOCUMENT_MAP.md`, `DISCLAIMER.md`, `docs/REPORT_AUTHOR_GUIDE.md`, `docs/RELEASE_NOTES.md` |
| [`AGENDA.md`](../AGENDA.md) | Maintainer + LLM agents | End of each session | → `docs/FEEDBACK_TRACKER.md` (status source) |
| [`HANDOVER.md`](../HANDOVER.md) | Next developer / LLM | Append at session close | ← back-references prior sessions only (LIFO, never edited) |
| [`CLAUDE.md`](../CLAUDE.md) | Every Claude / LLM session | When tripwires change | → `scripts/llm_onboard.py`, `scripts/llm_wrapup.py`, `HANDOVER.md` |
| [`SOLUTION_BLUEPRINT_V1.md`](../SOLUTION_BLUEPRINT_V1.md) | Architects, decision-makers | When solution architecture pivots | → `README.md`, `docs/PROJECT_MEMORY_DISCOVERY.md` |
| [`DISCLAIMER.md`](../DISCLAIMER.md) | Legal / compliance | Rarely | ← from `README.md` |

### Tier 2 — issue / feature tracking

| Doc | Audience | Updated by | Cross-references |
|---|---|---|---|
| [`docs/FEEDBACK_TRACKER.md`](FEEDBACK_TRACKER.md) | Maintainer + LLM | Every BUG/IDEA mention | → `HANDOVER.md` (entry per shipped item), `AGENDA.md` (Now/Next/Backlog mirror) |
| [`docs/PROJECT_MEMORY_DISCOVERY.md`](PROJECT_MEMORY_DISCOVERY.md) | Maintainer | When audit phase yields new memory | → `HANDOVER.md` (Session 30s/40s), tripwires cross-linked into `CLAUDE.md` |
| [`docs/RELEASE_NOTES.md`](RELEASE_NOTES.md) | Customer / report author | At each release cut | ← from `README.md`, `HANDOVER.md` (close blocks summarise) |

### Tier 3 — author + ops guides

| Doc | Audience | Cross-references |
|---|---|---|
| [`docs/REPORT_AUTHOR_GUIDE.md`](REPORT_AUTHOR_GUIDE.md) | Report author | → `MULTI_GENIE_SPACES_SETUP.md`, `ANALYTICS_KNOWLEDGE_BASE.md` |
| [`docs/MULTI_GENIE_SPACES_SETUP.md`](MULTI_GENIE_SPACES_SETUP.md) | Workspace admin | → `REPORT_AUTHOR_GUIDE.md` (Section D config) |
| [`docs/GATEWAY_MCP.md`](GATEWAY_MCP.md) | Workspace admin + maintainer | → `proxy/config.example.json`, `genieChatVisual/src/genie.ts` (target for Phase A wiring) |
| [`docs/ANALYTICS_KNOWLEDGE_BASE.md`](ANALYTICS_KNOWLEDGE_BASE.md) | Analytics lead | ← from `genieChatVisual/src/knowledgeBase.ts` (rules source) |
| [`docs/SETTINGS_COCKPIT_REFACTOR_SCREENING.md`](SETTINGS_COCKPIT_REFACTOR_SCREENING.md) | Maintainer | → `AGENDA.md` (IDEA-038 entry) |
| [`docs/RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md) | Maintainer | → `scripts/release-check.ps1`, `CLAUDE.md` (canonical run sequence) |
| [`docs/adr/`](adr/) | Maintainer + future contributors | ADR set capturing load-bearing technical decisions; see `docs/adr/README.md` for the index |

### Tier 4 — design references (image-based, generated)

| Folder | Purpose | Cross-references |
|---|---|---|
| [`_TempTestingImages/`](../_TempTestingImages/) | Working images, temp scratch | n/a — gitignored / temp |
| [`_TempTestingImages/Generated_Tier1/`](../_TempTestingImages/Generated_Tier1/) | 12 Gemini canonical mockups | ← `AI_INSIGHTS_DESIGN_PROMPTS.md` |
| [`_TempTestingImages/Generated_Tier2/`](../_TempTestingImages/Generated_Tier2/) | Tier-2 edge-state mockups | ← `AI_INSIGHTS_DESIGN_PROMPTS_TIER2.md` |
| [`_TempTestingImages/Generated_Master/`](../_TempTestingImages/Generated_Master/) | 17 master mockups (sub-grouped A/B/C/D) | ← `AI_INSIGHTS_DESIGN_PROMPTS_MASTER.md` |
| [`_TempTestingImages/Generated_ChatGPT/`](../_TempTestingImages/Generated_ChatGPT/) | 14 text artifacts (UI copy, KB libraries, synthetic outputs, docs) | ← `AI_INSIGHTS_CHATGPT_PROMPTS.md` |

### Tier 5 — design prompts (the briefs that generated Tier 4)

| Doc | What it generates | Output folder |
|---|---|---|
| [`_TempTestingImages/AI_INSIGHTS_DESIGN_BRIEF.md`](../_TempTestingImages/AI_INSIGHTS_DESIGN_BRIEF.md) | Architecture / design system spec | n/a (ref only) |
| [`_TempTestingImages/AI_INSIGHTS_DESIGN_PROMPTS.md`](../_TempTestingImages/AI_INSIGHTS_DESIGN_PROMPTS.md) | Tier 1 image prompts | → `Generated_Tier1/` |
| [`_TempTestingImages/AI_INSIGHTS_DESIGN_PROMPTS_TIER2.md`](../_TempTestingImages/AI_INSIGHTS_DESIGN_PROMPTS_TIER2.md) | Tier 2 image prompts | → `Generated_Tier2/` |
| [`_TempTestingImages/AI_INSIGHTS_DESIGN_PROMPTS_MASTER.md`](../_TempTestingImages/AI_INSIGHTS_DESIGN_PROMPTS_MASTER.md) | Master 23-image brief (sub-grouped) | → `Generated_Master/{A,B,C,D}_*` |
| [`_TempTestingImages/AI_INSIGHTS_CHATGPT_PROMPTS.md`](../_TempTestingImages/AI_INSIGHTS_CHATGPT_PROMPTS.md) | 14 ChatGPT text prompts (TXT-A through TXT-E) | → `Generated_ChatGPT/{A,B,C,D,E}_*` |
| [`_TempTestingImages/AI_INSIGHTS_CHATGPT_PROMPT_TXT-A4.md`](../_TempTestingImages/AI_INSIGHTS_CHATGPT_PROMPT_TXT-A4.md) | (Standalone helper, now folded into master — keep or delete) | → `Generated_ChatGPT/A_ui-copy/setup-section-summaries.md` |

### Tier 6 — review + lineage

| Doc | Purpose |
|---|---|
| `docs/FEEDBACK_BY_COPILOT.md` (untracked, local-only since Session 53) | Working scratchpad for in-flight Copilot review notes. The original Review #1 (2026-05-01, 1687 lines) is preserved in git history at commit `10aff09` for retrieval via `git show 10aff09:docs/FEEDBACK_BY_COPILOT.md`. |
| [`docs/archive/reports/VERIFICATION_REPORT_2026-04-18_spec-gap-audit.md`](archive/reports/VERIFICATION_REPORT_2026-04-18_spec-gap-audit.md) | Prior spec-gap audit, kept for historical context |
| [`docs/archive/`](archive/) | Superseded reference material |

---

## Update protocol — keep this map honest

When you add or remove a doc, update this file in the same change:

1. Add the new doc to the right Tier table.
2. Cross-link bidirectionally (point at the doc from related neighbours and back).
3. If the new doc is canonical (Tier 1-3), also add a row to **Quick lookup**.
4. If it's a design prompt (Tier 5), make sure its output folder shows in Tier 4.
5. Bump the **Updated** date at the top.

> The `scripts/llm_onboard.py` script reads CLAUDE.md, AGENDA.md, HANDOVER.md, README.md, and every `docs/*.md` at session start. New canonical docs land in onboarding for free.
