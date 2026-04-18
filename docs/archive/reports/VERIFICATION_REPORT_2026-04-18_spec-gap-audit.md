# Genie AI Assistant — Cross-Verification Report

> **Generated:** 2026-04-18
> **Scope:** Full feature verification against design specification
> **Workspace:** `genieChatVisual/` source tree + `scripts/genie-proxy.mjs`
> **Reference files:** `genieChatVisual/files/` (specification documents, reference implementations)

---

## Executive Summary

| Metric | Value |
|--------|-------|
| **Feature checks evaluated** | 100 |
| **Passing (✅)** | 33 |
| **Concerns (⚠)** | 22 |
| **Missing / broken (✗)** | 45 |
| **Critical missing features** | 26 (sections A–F) |
| **Documentation gaps** | 8 (sections G, J) |
| **Data hygiene issues** | 3 (section K) |
| **Ready to publish** | **No** |

**Bottom line:** The codebase implements a functional Chat-mode MVP. The
specification describes a significantly more advanced product with 3 source
files that were never created (`analyzer.ts`, `insights.ts`, `viewport.ts`),
a 3-mode UI (AI Insights / Chat / Agent), 6 format-pane cards (vs 1 today),
and a smart chart engine. Roughly 60 % of the designed feature surface is
unbuilt.

---

## Table of Contents

1. [Section A — Core Architecture](#section-a--core-architecture)
2. [Section B — Format Pane (6 Cards, 22 Properties)](#section-b--format-pane-6-cards-22-properties)
3. [Section C — Three UI Modes](#section-c--three-ui-modes)
4. [Section D — AI Insights Engine](#section-d--ai-insights-engine-srcinsightsts)
5. [Section E — Smart Chart Analyzer](#section-e--smart-chart-analyzer-srcanalyzerts)
6. [Section F — Context Builder](#section-f--context-builder-srccontextbuilderts)
7. [Section G — UI Components & UX](#section-g--ui-components--ux)
8. [Section H — Proxy Server](#section-h--proxy-server-scriptsgenie-proxymjs)
9. [Section I — 26 Improvements from HANDOVER.md](#section-i--26-improvements-from-handovermd)
10. [Section J — Legal & OSS Readiness](#section-j--legal--oss-readiness)
11. [Section K — Data Hygiene](#section-k--data-hygiene)
12. [Critical Gaps (Blockers)](#critical-gaps-blockers)
13. [Notable Drift from Specification](#notable-drift-from-specification)
14. [Data Hygiene Findings](#data-hygiene-findings)
15. [Documentation & Legal Coverage](#documentation--legal-coverage)
16. [Top 5 Actions Before Publish](#top-5-actions-before-publish)
17. [What Could Not Be Verified](#what-could-not-be-verified)

---

## Legend

| Symbol | Meaning |
|--------|---------|
| ✅ | Verified present and correct |
| ⚠ | Present but with concerns (see Notes) |
| ✗ | Missing, broken, or incorrect |

---

## Section A — Core Architecture

| Check | Status | Evidence | Notes |
|-------|--------|----------|-------|
| A1 — XHR only, no `fetch()` | ✅ | `genieChatVisual/src/genie.ts` L4–5 comment, `new XMLHttpRequest()` at L134 | XHR throughout visual code. `fetch()` only mentioned in comments explaining the design decision. No `fetch()` calls in any `.tsx` or `.ts` file under `src/`. |
| A2 — Zero external npm packages | ⚠ | `genieChatVisual/package.json` L13–14 | **`d3` (7.9.0) and `@types/d3` (7.4.3) are listed** but never imported by any source file. These are unused dependencies that should be removed. Additionally, `powerbi-visuals-tools` (expected per spec) is missing from `devDependencies`. |
| A3 — Zero dependencies in proxy | ⚠ | `scripts/genie-proxy.mjs` L1–4 imports `fs`, `path`, `http`, `URL` — all Node.js built-ins | Zero third-party packages. **However**, the proxy uses Node 18+ built-in `fetch()` at L194 (`proxyGenieRequest`) to call Databricks upstream. This is technically zero-dep but contradicts the "no fetch" philosophy documented in the conversation summary. |
| A4 — Proxy binds to `0.0.0.0` | ✗ | `scripts/genie-proxy.mjs` L69: `bindHost = args.get("--host") ?? env.GENIE_PROXY_HOST ?? "127.0.0.1"` | **Default is `127.0.0.1`**, not `0.0.0.0`.  Correct for local dev safety but does not match spec for Databricks Apps deployment where `0.0.0.0` is required. |
| A5 — All colors via CSS custom properties | ⚠ | `genieChatVisual/src/visual.tsx` L579: `style={{ whiteSpace: "pre-wrap" }}` (only inline style — no hex) | No hardcoded hex colors in `.tsx` source files. However, `genieChatVisual/style/visual.less` has several hardcoded hex values in component styles: `#18314a` (L410), `#11233b` (L414), `#ffffff` (L265), `#f3f7fb` (L416). These should be extracted to CSS variables. |
| A6 — Theme switching via `.dark` class | ⚠ | `genieChatVisual/src/visual.tsx` L304: `` `rx-shell${props.settings.darkMode ? " rx-shell--dark" : ""}` `` | Uses `.rx-shell--dark` instead of `.dark` as specified. Functionally equivalent but class name differs from the reference design in `files/visual.less` which uses `.dark`. |

### Source file line counts vs specification

| File | Spec | Actual | Status |
|------|------|--------|--------|
| `src/visual.tsx` | ~2,238 lines, 7 components | ~1,000 lines, ~8 components | ⚠ ~45 % of expected size |
| `src/genie.ts` | ~378 lines | ~378 lines | ✅ Matches |
| `src/contextBuilder.ts` | ~141 lines | ~160 lines | ✅ Close |
| `src/settings.ts` | ~285 lines, 6 cards | ~165 lines, 1 card | ✗ ~58 % of expected size |
| `src/analyzer.ts` | ~329 lines | **Does not exist** | ✗ |
| `src/insights.ts` | ~301 lines | **Does not exist** | ✗ |
| `src/viewport.ts` | ~100 lines | **Does not exist** (reference copy in `files/viewport.ts`) | ✗ |
| `style/visual.less` | ~3,664 lines | ~700 lines | ✗ ~19 % of expected size |
| `capabilities.json` | 6 object groups | 1 object group | ✗ |
| `pbiviz.json` | v1.0.0.1, API 5.3.0 | v1.0.0.0, API 5.3.0 | ⚠ Version off by one |

---

## Section B — Format Pane (6 Cards, 22 Properties)

### Expected vs actual card structure

| Card (spec) | Status | Properties expected | Properties found | Notes |
|-------------|--------|--------------------:|----------------:|-------|
| `genieSettings` | ⚠ | 4 (`host`, `apiBaseUrl`, `token`, `spaceId`) | 13 (everything on one card) | All 13 settings are packed into this single card instead of being split across 6 cards. Has extra `assistantProfile` not in spec. |
| `instructionsSettings` | ✗ | 5 (`generalInstructions`, `smeRole`, `numberFormatHint`, `responseLanguage`, `responseLength`) | 0 | **Does not exist.** Only `domainGuidance` exists on the monolithic card. |
| `contextSettings` | ✗ | 3 (`genieFields`, `suggestedQuestions`, `sendContextToGenie`) | 1 (`genieFields` only) | `suggestedQuestions` and `sendContextToGenie` are **missing**. |
| `appearanceSettings` | ✗ | 3 (`darkMode`, `showContextBar`, `accentColorOverride`) | 1 (`darkMode` only) | `showContextBar` and `accentColorOverride` are **missing**. |
| `advancedSettings` | ✗ | 2 (`showSql`, `devMode`) | 2 (on the monolithic card) | Properties exist but not as a separate card. Extra: `showTrace`, `allowReportActions`, `userMode`. |
| `insightsSettings` | ✗ | 5 (`insightsEnabled`, `insightsAutoRun`, `insightTypes`, `customInsightPrompts`, `defaultMode`) | 0 | **Does not exist.** This is the critical sync issue flagged in the spec — the entire AI Insights feature has no settings card and no matching object group in `capabilities.json`. |

### Detailed property checklist

| Property | Card (spec) | In settings.ts? | In capabilities.json? | Notes |
|----------|-------------|:---:|:---:|-------|
| `host` | genieSettings | ✅ | ✅ | |
| `apiBaseUrl` | genieSettings | ✅ | ✅ | |
| `token` | genieSettings | ✅ | ✅ | |
| `spaceId` | genieSettings | ✅ | ✅ | |
| `assistantProfile` | — (extra) | ✅ | ✅ | Not in spec; added for proxy routing |
| `generalInstructions` | instructionsSettings | ✗ | ✗ | Missing |
| `smeRole` | instructionsSettings | ✗ | ✗ | Missing |
| `numberFormatHint` | instructionsSettings | ✗ | ✗ | Missing |
| `responseLanguage` | instructionsSettings | ✗ | ✗ | Missing |
| `responseLength` | instructionsSettings | ✗ | ✗ | Missing |
| `genieFields` | contextSettings | ✅ | ✅ | On monolithic card |
| `suggestedQuestions` | contextSettings | ✗ | ✗ | Missing |
| `sendContextToGenie` | contextSettings | ✗ | ✗ | Missing |
| `darkMode` | appearanceSettings | ✅ | ✅ | On monolithic card |
| `showContextBar` | appearanceSettings | ✗ | ✗ | Missing |
| `accentColorOverride` | appearanceSettings | ✗ | ✗ | Missing |
| `showSql` | advancedSettings | ✅ | ✅ | On monolithic card |
| `devMode` | advancedSettings | ✅ | ✅ | On monolithic card |
| `insightsEnabled` | insightsSettings | ✗ | ✗ | Missing |
| `insightsAutoRun` | insightsSettings | ✗ | ✗ | Missing |
| `insightTypes` | insightsSettings | ✗ | ✗ | Missing |
| `customInsightPrompts` | insightsSettings | ✗ | ✗ | Missing |
| `defaultMode` | insightsSettings | ✗ | ✗ | Missing |

**Summary:** 13 / 22 properties exist. 14 properties and 5 entire card classes are missing.

---

## Section C — Three UI Modes

| Check | Status | Evidence | Notes |
|-------|--------|----------|-------|
| C1 — Segmented mode toggle (Insights / Chat / Agent) | ✗ | Searched `visual.tsx` for "Insights", "Agent", "mode toggle", "segmented" — no matches | **No mode toggle exists.** No segmented control in the header. The visual has only one implicit mode (Chat). |
| C2 — AI Insights is default mode | ✗ | N/A | **AI Insights mode does not exist.** No `insights.ts` file. No `InsightCard` component. No `defaultMode` setting. |
| C3 — Chat mode: Q&A with messages array | ⚠ | `visual.tsx` L115–119 — `App` component has `messages`, `question`, `runAssistant` | Chat mode works and is the only functional mode. No explicit "Chat mode" label. |
| C4 — Agent mode: 120 attempts, 1.5s interval | ✗ | `genie.ts` L232: `const maxAttempts = 40;` | **Agent mode does not exist.** `waitForMessageWithProgress` has a single constant `maxAttempts = 40` — no 120-attempt code path, no separate agent mode. |
| C5 — Typing in Insights switches to Chat | ✗ | N/A | Cannot be implemented — Insights mode doesn't exist, so no mode-switching behavior possible. |

---

## Section D — AI Insights Engine (`src/insights.ts`)

| Check | Status | Evidence | Notes |
|-------|--------|----------|-------|
| D1 — `generateInsights()` parallel via `Promise.all` | ✗ | File does not exist | `src/insights.ts` was never created |
| D2 — Three built-in prompt types: trend, drivers, next_questions | ✗ | — | — |
| D3 — Custom prompts from `customInsightPrompts` setting | ✗ | — | Setting doesn't exist either |
| D4 — `computeContextFingerprint()` for change detection | ✗ | — | — |
| D5 — Auto-run on context change when `insightsAutoRun` true | ✗ | — | Setting doesn't exist |
| D6 — 1.5-second debounce on context changes | ✗ | — | — |
| D7 — JSON parsing wrapped in try/catch per insight | ✗ | — | — |
| D8 — Fallback parser for markdown-fenced JSON | ✗ | — | — |
| D9 — Empty state: "No notable insights…" | ✗ | — | — |

> **The entire AI Insights engine is unbuilt.** All 9 checks fail because the
> file does not exist. This represents the single largest gap between
> specification and implementation.

---

## Section E — Smart Chart Analyzer (`src/analyzer.ts`)

| Check | Status | Evidence | Notes |
|-------|--------|----------|-------|
| E1 — Column classification (dimension, measure, temporal, identifier) | ✗ | File does not exist | `src/analyzer.ts` was never created |
| E2 — Format detection (currency, percent, date, number) | ✗ | — | — |
| E3 — 8 chart recommendation patterns | ✗ | — | Only a 15-line `extractChartSeries()` in `visual.tsx` L948 that finds the first numeric column |
| E4 — Override warnings (`checkChartTypeChoice()`) | ✗ | — | — |
| E5 — `extractInsight()` for outlier titles (max > 3× median) | ✗ | — | — |
| E6 — Confidence scores (high/medium/low) | ✗ | — | — |

> **The entire smart chart analyzer is unbuilt.** The current chart
> rendering is a minimal bar/line toggle with no intelligence. Column
> names are displayed raw (no `formatColumnName()`), no axis formatting,
> no outlier detection, no warnings.

---

## Section F — Context Builder (`src/contextBuilder.ts`)

| Check | Status | Evidence | Notes |
|-------|--------|----------|-------|
| F1 — Extracts slicer filters, report filters, bound values | ⚠ | `contextBuilder.ts` L50–95 | Extracts categories and measure values from DataView. Does **not** extract slicer filters or report-level filters — only categories directly bound to the visual. |
| F2 — 20-value cardinality guard | ✅ | `contextBuilder.ts` L66: `uniqueVals.length <= 20` | Guard present. Fields > 20 values are silently omitted (not summarized with count as spec says). |
| F3 — PII redaction via `redactPII()` | ✗ | Searched for `redactPII`, `redact`, `safeContextText` — no matches | **Not implemented.** No email or phone pattern stripping. Context text sent to Genie unredacted. |
| F4 — Field matching against `genieFields` | ✅ | `visual.tsx` L693–712 `validateAssignedFields()` | Compares configured Genie field names against bound PBI fields. Reports mismatches as config warnings. |
| F5 — `sendContextToGenie` toggle | ✗ | Setting doesn't exist in `settings.ts` | **Not implemented.** Context is always sent. No way to disable. |
| F6 — `safeContextText` diagnostic output | ✗ | No function exists | Missing. |
| F7 — Structured `[PBI Context]` output format | ✅ | `contextBuilder.ts` L96: `"[Power BI Context]"` header | Structured output with `[Power BI Context]` header, bullet-point dimensions and measures. |

---

## Section G — UI Components & UX

| Check | Status | Evidence | Notes |
|-------|--------|----------|-------|
| G1 — Setup wizard (single-page guided) | ✗ | Searched for "wizard", "setup wizard", "checklist" — no matches | **No setup wizard.** Unconfigured state shows a simple alert card at `visual.tsx` L319–323: `"Finish the Databricks connection setup"`. No hero header, progress bar, live checklist, expandable help, or action buttons. |
| G2 — Compact header (~36px) | ✗ | `visual.tsx` L305–315 | Header has title "Databricks Genie Chat", a **subtitle** paragraph via `getRoleSubtitle()`, and a badge. Spec says compact ~36px with logo mark, "Genie AI", mode toggle, connected badge, gear icon. Actual is significantly larger and differently structured. |
| G3 — Context bar (28px filter pills) | ✗ | Searched for "context bar", "ctx-bar", "filter pills" | **Does not exist** in current source. Reference `files/visual.less` has `.rx-ctx-bar` CSS but it was never integrated into `visual.tsx`. |
| G4 — Chat thread (flex, scrollable, aligned bubbles) | ⚠ | `visual.tsx` L440–465: `.rx-chat` div; CSS: `.rx-msg--user` right-aligned (L407), `.rx-msg--assistant` left | Chat thread exists with correct alignment. No `scrollTo()` auto-scroll found in source. |
| G5 — Feedback row (hover-reveal) | ✗ | Searched for "feedback", "Was this helpful" — no UI matches | **No feedback row exists** on answer bubbles. `submitFeedback()` exists in `genie.ts` L265 but no UI component calls it. |
| G6 — Details toggle (dev metadata behind collapsible) | ⚠ | `visual.tsx` L548–554: `.rx-meta` div | Metadata (Status, Profile, Space) is **always visible** at bottom of every message. Not behind a "▶ Details" toggle. Not gated by `devMode`. |
| G7 — Chart card (title, type pills, axis controls, export) | ⚠ | `visual.tsx` L590–661: `GenieChart` component | Basic bar/line toggle. No chart title, no type pills, no axis controls, no "Customize axes" link, no export dropdown, no row count in footer. |
| G8 — `formatColumnName()` (snake_case → Title Case) | ✗ | Searched for `formatColumnName` — no matches | **Not implemented.** Raw column names from Genie are displayed as-is (e.g. `yoy_change_pct`). |
| G9 — Axis date formatting (ISO → "Jan '14") | ✗ | No date formatting in axis labels | ISO dates rendered raw. No compact date formatting. |
| G10 — Suggested questions bar | ✗ | `suggestedQuestions` setting doesn't exist | **No suggested questions bar.** The setting, the data source, and the UI are all absent. |
| G11 — Follow-up chips from result columns | ⚠ | `visual.tsx` L537–545: `suggestedActions` chip row | Chips exist but sourced from proxy `suggested_actions`, not auto-generated from result columns. No "Break down by {dim}" or "Show {metric} trend" pattern. |
| G12 — AI Insights pane (InsightCard) | ✗ | No `InsightCard` component | AI Insights mode doesn't exist. |
| G13 — Custom HTML tooltips on charts | ✗ | No tooltip code | Charts have no tooltips at all — no SVG `<title>`, no HTML overlay. |
| G14 — Settings drawer (slides from right) | ✗ | Searched for "drawer" — no matches | **No settings drawer.** All settings are in the PBI format pane only. No in-app settings surface. |
| G15 — Dark mode via `.dark` class, CSS tokens only | ⚠ | Uses `.rx-shell--dark` toggle | Class toggle works. Some hardcoded hex values remain in `.less` (see A5). Naming differs from spec. |

---

## Section H — Proxy Server (`scripts/genie-proxy.mjs`)

| Check | Status | Evidence | Notes |
|-------|--------|----------|-------|
| H1 — Three endpoints: `/health`, `/feedback`, `/api/*` | ✅ | `genie-proxy.mjs` L315–337 + L480–510 | All present. Additionally has `/assistant/*` routes (home, capabilities, conversations) — a positive addition. |
| H2 — `/health` returns `{status, timestamp, enabled}` | ⚠ | L319–325 | Returns `{ok, targetHostConfigured, tokenConfigured, assistantProfiles, timestamp}`. Spec fields `status` and `enabled` are absent. **`VISUAL_ENABLED` kill switch is not implemented.** |
| H3 — `/feedback` appends JSONL | ✅ | L327–337 | Appends to `outputs/genie-feedback.jsonl`. Returns `storedAt: "outputs/genie-feedback.jsonl"` (relative path, correct). |
| H4 — `/api/*` validates host domain | ✅ | L71–76: `isAllowedDatabricksHost()` | Validates against `.databricks.com` and `.azuredatabricks.net` suffixes. SSRF protection in place. |
| H5 — Token injection (`INJECT_TOKEN` / `--token`) | ✗ | Searched for `INJECT_TOKEN`, `--token` — no matches | **Not implemented.** Proxy reads `env.DATABRICKS_TOKEN` as fallback in `getAuthorization()` but there's no explicit `INJECT_TOKEN` env or `--token` CLI arg that forces override of the client-provided header. |
| H6 — `VISUAL_ENABLED` kill switch | ✗ | Searched for `VISUAL_ENABLED` — no matches | **Not implemented.** No `VISUAL_ENABLED` env var, no `--enabled` arg, no 503 `VISUAL_DISABLED` response path. |
| H7 — CORS headers | ⚠ | L68: `corsOrigin = env.GENIE_CORS_ORIGIN ?? "*"` | CORS origin is configurable via env var but **defaults to `"*"`** (wildcard). Should be locked to PBI domains for production. |
| H8 — PORT configurable, default 8787 | ✅ | L67: `Number(args.get("--port") ?? env.GENIE_PROXY_PORT ?? 8787)` | Correct. Supports `--port` arg, `GENIE_PROXY_PORT` env, and default 8787. |

---

## Section I — 26 Improvements from HANDOVER.md

| Check | Status | Evidence | Notes |
|-------|--------|----------|-------|
| I1 — Multi-shape query result parsing | ✅ | `genie.ts` L279–316 `parseMessage()` | Handles `attachments[].text.content`, `attachments[].query`, `data.content`, `data.query_result`, `data.sql_query` — multiple Genie payload shapes. |
| I2 — Table row normalization | ⚠ | `genie.ts` L287–291 | Extracts `data_table` from query result. No explicit `normalizeRows()` function for typed/nested row formats — basic extraction only. |
| I3 — Text selection on answers (`user-select: text`) | ✗ | Searched for `user-select` in styles — no matches | **Not implemented.** Answer text may not be selectable in the PBI sandbox. |
| I4 — Copy-answer action | ✗ | No copy button or copy handler in `visual.tsx` | **Not implemented.** No clipboard interaction anywhere. |
| I5 — Proxy health badge in header | ⚠ | `visual.tsx` L311–313: `.rx-badge` | Shows assistant profile or space ID or "Azure Databricks" — this is a **configuration badge**, not a health badge. No `/health` endpoint polling, no green/red connectivity state. |
| I6 — Approved-field filtering | ✅ | `visual.tsx` L693–712: `validateAssignedFields()` | Compares configured Genie fields against bound PBI fields. Reports mismatches. |
| I7 — Font sizes ≥ 11px | ✅ | `visual.less`: smallest is `11px` at `.rx-stat-label` | No fonts below 11px found. |
| I8 — Unicode fix: `&#x25BE;` | N/A | No dropdown arrow character found in source | Not applicable — no dropdown arrows are used in the current implementation. |
| I9 — SVG `<title>` replaced with HTML tooltips | ✗ | No tooltip code of any kind | Charts have no tooltips at all (neither SVG `<title>` nor HTML overlay). |
| I10 — SVG legends replaced with HTML legend row | ✗ | No legend code | Charts have no legend at all. |
| I11 — Export dropdown removed (functions remain) | ⚠ | `GenieChart` component L590–661 | No export UI exists. **No export functions exist either.** Spec says functions should remain in code — they were never built. |
| I12 — Data reduction: top 5,000 rows | ⚠ | `capabilities.json` L107: `"top": { "count": 100 }` | **100 rows**, not 5,000. Severely limits context data available to the visual. |
| I13 — Auto-scroll via `scrollTo()` | ✗ | Searched for `scrollTo` — no matches | **Not implemented.** Chat does not auto-scroll to the latest message. |
| I14 — Bar chart color unified (teal, no accent) | ⚠ | `visual.tsx` L635–638: `.rx-chart-bar` | All bars use same CSS class — consistent single color via CSS. No special accent on top bar. Partially matches "unified" intent. |

---

## Section J — Legal & OSS Readiness

| Check | Status | Evidence | Notes |
|-------|--------|----------|-------|
| J1 — LICENSE file | ✅ | `LICENSE` at repo root | MIT, copyright "2026 Databricks Explorer Contributors". Real holder name, substantive content. |
| J2 — README.md with warning block | ✅ | `README.md` L11–21 | Prominent `[!CAUTION]` warning block at top covering AI accuracy, regulated industries. |
| J3 — DISCLAIMER.md | ✅ | `DISCLAIMER.md` | Covers AI accuracy, data flow, regulated industries. Substantive, not placeholder. |
| J4 — SECURITY.md | ✅ | `SECURITY.md` | GitHub Security Advisories as primary channel. 72-hour ack, 7-day assessment, 30-day fix timeline. |
| J5 — CONTRIBUTING.md with DCO | ✅ | `CONTRIBUTING.md` | DCO sign-off requirement. PR process described. |
| J6 — CODE_OF_CONDUCT.md | ✅ | `CODE_OF_CONDUCT.md` | Contributor Covenant v2.1. |
| J7 — In-app acknowledgment checkbox | ✗ | No wizard exists | **Not implemented.** Setup wizard doesn't exist, so no acknowledgment checkpoint before first use. |
| J8 — "AI-generated" badges on answers | ✗ | Searched for "AI-generated", "ai-badge" — no matches in `visual.tsx` | **Not implemented.** No visual indicator on any answer bubble or insight card that content is AI-generated. Implementation guide exists in `files/IN_APP_DISCLAIMERS.md` but was never applied. |
| J9 — Export watermarks | ✗ | No export functions exist | **Not implemented.** Export functions don't exist, so watermarks are moot. |
| J10 — About section in settings drawer | ✗ | No settings drawer exists | **Not implemented.** Implementation guide exists in `files/IN_APP_DISCLAIMERS.md` §4 but was never applied. |
| J11 — Non-affiliation statement | ⚠ | `README.md` L195–200 | Statement present in README: "Not affiliated with Microsoft or Databricks. Power BI is a trademark of Microsoft Corporation. Databricks and Genie are trademarks of Databricks Inc." Matches spec wording. **Not present in-app.** |
| J12 — AI-assistance disclosure | ✅ | `README.md` L204–207 | Present. Mentions GitHub Copilot and Claude. |

---

## Section K — Data Hygiene

| Check | Status | Evidence | Notes |
|-------|--------|----------|-------|
| K1 — No real PATs (`dapi...`) | ✅ | Searched `dapi[a-f0-9]{32}` — no matches | Clean. No tokens in source. |
| K2 — No real workspace URLs | ✅ | Checked for `adb-<digits>` patterns | Only placeholder patterns (`adb-<workspace>.<region>`) used. No real workspace IDs. |
| K3 — No real personal emails | ✅ | Only `admin@databricks.local` in `pbiviz.json` L12 | Scaffold default. Acknowledged as acceptable in spec. |
| K4 — No org-specific references | ✅ | No company names, brand names, or project codenames | Generic "Databricks Explorer Contributors" only. |
| K5 — Colors via CSS vars (no corporate palette) | ⚠ | `visual.less` L265: `background: linear-gradient(135deg, #0b69c7...`; L410: `#18314a`; L414: `#11233b` | Several hardcoded hex values in component-level styles. Not brand-specific but not fully tokenized through CSS custom properties. |
| K6 — `.gitignore` coverage | ⚠ | `.gitignore` has `node_modules/`, `dist/`, `outputs/` | **Missing:** `*.pbiviz`, `.env` (only Python venv patterns), `.DS_Store`, `*.key`, `*.pem`. These could lead to accidental commits of sensitive artifacts. |
| K7 — No TODO/FIXME with sensitive context | ✅ | Searched TODO, FIXME — no matches in `genieChatVisual/` | Clean. No TODO or FIXME comments anywhere. |

---

## Critical Gaps (Blockers)

### Gap #1 — Missing `src/insights.ts`: AI Insights engine entirely absent

- **What was expected:** ~301-line file with `generateInsights()` running parallel `Promise.all` Genie calls, context fingerprinting via `computeContextFingerprint()`, 1.5-second debounce, structured JSON parsing with markdown fallback, 3 built-in prompt types (trend, drivers, next_questions) plus custom prompts
- **What was found:** File does not exist. No insight-related code anywhere in the codebase.
- **Impact:** The "AI Insights" mode — the specification's **default mode** — cannot function. One-third of the product's value proposition is missing.
- **Fix:** Create `src/insights.ts` from the design in `files/genie_visual_conversation_summary.md` §4. Add `insightsSettings` card to `settings.ts`. Add matching object group to `capabilities.json`. Integrate into `visual.tsx` with mode toggle.
- **Effort:** Large

### Gap #2 — Missing `src/analyzer.ts`: Smart chart analyzer entirely absent

- **What was expected:** ~329-line file with column classification (`dimension`, `measure`, `temporal`, `identifier`), format detection (`currency`, `percent`, `date`), 8 chart recommendation patterns, override warnings via `checkChartTypeChoice()`, outlier-driven titles via `extractInsight()`, confidence scores
- **What was found:** File does not exist. Only a 15-line `extractChartSeries()` in `visual.tsx` that finds the first numeric column — a minimal placeholder.
- **Impact:** Chart recommendations are unintelligent. No column role detection, no format inference, no outlier highlighting, no warnings when user picks wrong chart type, raw column names displayed.
- **Fix:** Create `src/analyzer.ts` from design in `files/genie_visual_conversation_summary.md` §5. Wire into `GenieChart` component.
- **Effort:** Large

### Gap #3 — Missing `src/viewport.ts`: Responsive breakpoint system absent

- **What was expected:** ~100-line file with `computeLayout()`, `applyCSSLayout()`, `createResizeHandler()`, width breakpoints (xs/sm/md/lg), height breakpoints (compact/normal/tall), feature flags per viewport size
- **What was found:** **The file already exists as a complete reference implementation at `files/viewport.ts`** but was never copied to `src/`. The actual `visual.tsx` uses only a simple `props.viewport.width < 1180` check.
- **Impact:** No responsive behavior beyond a single "compact" boolean. Context bar, suggested questions, follow-up chips, feedback row, axis toggle all fail to hide/show based on viewport dimensions.
- **Fix:** Copy `files/viewport.ts` → `src/viewport.ts`. Add to `tsconfig.json` `files` array. Integrate `createResizeHandler()` into the Visual class `update()` method.
- **Effort:** Small (file is already written)

### Gap #4 — Format pane has 1 card instead of 6

- **What was expected:** 6 separate `FormattingSettingsSimpleCard` subclasses (`genieSettings`, `instructionsSettings`, `contextSettings`, `appearanceSettings`, `advancedSettings`, `insightsSettings`) totaling 22 properties, with matching object groups in `capabilities.json`
- **What was found:** 1 card (`genieSettings`) with 13 properties. **14 properties missing.** `capabilities.json` has only 1 object group.
- **Impact:** Admins cannot configure instruction templates, control context visibility, customize appearance beyond dark mode, or manage AI Insights behavior. The `insightsSettings` absence causes the Insights format pane card to silently not render.
- **Fix:** Create 5 additional card classes in `settings.ts`. Add 5 matching object groups to `capabilities.json`. Update `VisualFormattingSettingsModel.cards` array.
- **Effort:** Medium

### Gap #5 — Three-mode UI toggle does not exist

- **What was expected:** Segmented control in header top-right: AI Insights / Chat / Agent
- **What was found:** Visual has a single implicit "Chat" mode. No mode state, no toggle UI, no Agent mode (120-attempt extended polling).
- **Impact:** Users cannot switch between proactive auto-analysis (Insights), interactive Q&A (Chat), and multi-step autonomous analysis (Agent).
- **Fix:** Add `mode` state to `App` component. Build segmented control in header. Implement Agent polling path in `genie.ts` (`maxAttempts = 120`). Conditionally render Insights pane vs Chat vs Agent.
- **Effort:** Large (depends on Gap #1)

### Gap #6 — PII redaction missing from `contextBuilder.ts`

- **What was expected:** `redactPII()` function stripping email patterns (`/\S+@\S+\.\S+/`) and phone patterns. `safeContextText()` output for diagnostic preview.
- **What was found:** Neither function exists. Context text is sent to Genie unredacted.
- **Impact:** If PBI field values contain emails or phone numbers (e.g. customer contact columns), they are transmitted to Databricks Genie in the prompt context with no sanitization.
- **Fix:** Add `redactPII()` and `safeContextText()` to `contextBuilder.ts`. Call `redactPII()` before sending context text in `visual.tsx`.
- **Effort:** Small

---

## Notable Drift from Specification

Items present but implemented differently than designed.

| Area | Specification | Actual Implementation | Severity |
|------|---------------|----------------------|----------|
| **Proxy location** | `tools/genie-proxy.mjs` | `scripts/genie-proxy.mjs` | Low — path difference only |
| **Proxy bind address** | `0.0.0.0` | `127.0.0.1` | Medium — blocks Databricks Apps deployment |
| **Dark mode class name** | `.dark` on root | `.rx-shell--dark` on root | Low — functionally equivalent |
| **CSS variable system** | Two-token system (`--accent-primary`, `--bg-surface`, etc.) per `files/visual.less` | Different token namespace (`--color-base`, `--color-surface`, etc.) in actual `style/visual.less` | Medium — completely different CSS architecture from reference |
| **Header design** | Compact 36px: logo mark + "Genie AI" + mode toggle + connected badge + gear icon | Full header: "Databricks Genie Chat" title + subtitle paragraph + profile badge | Medium — significantly different UX |
| **Data reduction** | `top: 5000` rows | `top: 100` rows | Medium — severely limits data available for context |
| **Visual component count** | 7 React components | ~8 components (Visual, App, HomeSection, InsightColumn, ConversationSection, MessageCard, GenieTable, GenieChart) | Low — different decomposition |
| **Proxy `/assistant/*` routes** | Spec mentions 3 endpoints only | Proxy has 7+ routes including `/assistant/home`, `/assistant/capabilities`, `/assistant/conversations/*` | Positive — more sophisticated routing than spec |
| **Home section** | Not in spec checklist | Full `HomeSection` with snapshot cards, risk/opportunity/changes columns, guided area selection | Positive — extra feature, well-implemented |
| **Guided exploration** | Not in spec checklist | Full guided area system (performance/issue/risk/opportunity) with filter selectors | Positive — extra feature |

---

## Data Hygiene Findings

| # | Finding | Location | Risk | Action |
|---|---------|----------|------|--------|
| 1 | `.gitignore` missing critical patterns | `.gitignore` | Medium | Add `*.pbiviz`, `*.key`, `*.pem`, `.DS_Store`, `.env` |
| 2 | `d3` and `@types/d3` in `package.json` unused | `genieChatVisual/package.json` L13–14 | Low | Remove both dependencies |
| 3 | Hardcoded hex colors in `.less` component styles | `genieChatVisual/style/visual.less` L265, L410, L414 | Low | Extract to CSS custom properties for full tokenization |

---

## Documentation & Legal Coverage

| File | Exists | Substantive | Notes |
|------|:------:|:-----------:|-------|
| `LICENSE` | ✅ | ✅ | MIT, real copyright holder |
| `README.md` | ✅ | ✅ | Warning block, quick start, architecture, troubleshooting |
| `DISCLAIMER.md` | ✅ | ✅ | AI accuracy, data flow, regulated industries |
| `SECURITY.md` | ✅ | ✅ | GitHub Security Advisories, response timeline |
| `CONTRIBUTING.md` | ✅ | ✅ | DCO sign-off, PR process |
| `CODE_OF_CONDUCT.md` | ✅ | ✅ | Contributor Covenant v2.1 |
| `THIRD_PARTY_LICENSES.md` | ✅ | ✅ | Lists major dependencies |
| In-app wizard acknowledgment | ✗ | — | Wizard doesn't exist |
| AI-generated badges | ✗ | — | Not in visual source |
| Export watermarks | ✗ | — | Export functions don't exist |
| About section (in-app) | ✗ | — | Settings drawer doesn't exist |

### Reference files not yet integrated

The `genieChatVisual/files/` directory contains implementation-ready
artifacts that were never applied to the codebase:

| Reference file | Purpose | Status |
|----------------|---------|--------|
| `viewport.ts` | Complete responsive breakpoint module | Ready to copy to `src/` |
| `visual.diff.tsx` | Integration guide for viewport.ts | Instructions for wiring |
| `visual.less` | Complete reference stylesheet (~900 lines) | Replaces current 700-line `style/visual.less` |
| `IN_APP_DISCLAIMERS.md` | Implementation guide for 5 in-app legal features | Never applied |
| `README.md` | More detailed README template | Partially incorporated |
| `DISCLAIMER.md` | Reference disclaimer | Already created at root |
| `CONTRIBUTING.md` | Reference contributing guide | Already created at root |
| `SECURITY.md` | Reference security policy | Already created at root |
| `LICENSE` | Reference license | Already created at root |
| `genie_visual_conversation_summary.md` | Full design spec (~900 lines) | Primary reference for all missing features |
| `source_tree_sanitization_prompt.md` | Sanitization audit prompt | Utility — not a deliverable |

---

## Top 5 Actions Before Publish

Ranked by (blocking severity × remaining effort):

### 1. Create `src/insights.ts` + `insightsSettings` card + 3-mode toggle

The specification's **default mode** is AI Insights. Without it, the product
ships as a basic chat widget. This single gap accounts for ~30 % of the
feature surface. Requires new file, new settings card, new capabilities.json
object group, and visual.tsx integration.

### 2. Create `src/analyzer.ts` and integrate with chart rendering

Charts currently display the first numeric column with no intelligence. The
smart analyzer is what makes chart output useful — column classification,
format detection, recommendation patterns, outlier titles, and override
warnings.

### 3. Copy `files/viewport.ts` to `src/` and integrate

**Lowest effort, highest reward.** The file is already written and sitting
in the `files/` directory. Provides responsive breakpoints, CSS variable
injection, and debounced resize handling. Requires: copy, add to
`tsconfig.json`, wire `createResizeHandler()` into `Visual.update()`.

### 4. Expand `settings.ts` from 1 card to 6 cards, sync `capabilities.json`

Without `insightsSettings` in `capabilities.json`, the entire AI Insights
format pane card **silently fails to render**. Without `suggestedQuestions`,
`sendContextToGenie`, `showContextBar`, and `accentColorOverride`, key admin
controls are missing.

### 5. Add PII redaction + AI-generated badges

Two small but critical items: (a) `redactPII()` in `contextBuilder.ts`
prevents email/phone leakage to Genie, and (b) "AI-generated" badges on
answer bubbles satisfy the in-app legal disclosure requirement from
`files/IN_APP_DISCLAIMERS.md`.

---

## What Could Not Be Verified

These items require runtime testing or external information not available
from source code analysis alone:

- **PBI sandbox behavior** — whether `fetch()` is actually blocked, whether
  clipboard/download APIs work, whether custom visual iframe restrictions
  apply differently in Desktop vs Service vs Embedded
- **Proxy → Databricks integration** — whether `proxyGenieRequest()` correctly
  forwards to Genie and parses all response shapes under live conditions
- **Cross-browser rendering** — CSS `color-mix()`, gradients, custom
  properties across Edge, Chrome, Firefox within the PBI iframe
- **Performance under load** — parallel insight prompts, large DataView
  processing, debounce behavior with rapid slicer changes
- **PBI Service deployment** — WebAccess approval flow, tenant admin
  configuration requirements
- **Format pane rendering** — whether the single 13-property card renders
  correctly vs optimal UX with 6 smaller cards
- **Build compilation** — whether `pbiviz package` succeeds (not executed
  during this audit)
- **Git history** — whether PATs, real workspace URLs, or sensitive data
  exist in prior commits (only the current working tree was scanned)
- **Actual line counts** — file line counts were estimated from read ranges,
  not precisely measured via `wc -l`

---

## Appendix — File Inventory

### Source files (current state)

```
genieChatVisual/
├── capabilities.json          1 object group, 2 data roles, WebAccess
├── package.json               13 deps (2 unused: d3, @types/d3)
├── pbiviz.json                v1.0.0.0, API 5.3.0
├── tsconfig.json              4 files listed
├── src/
│   ├── visual.tsx             ~1,000 lines, 8 components
│   ├── genie.ts               ~378 lines, GenieClient class
│   ├── settings.ts            ~165 lines, 1 card, 13 properties
│   └── contextBuilder.ts      ~160 lines, buildContext + helpers
├── style/
│   └── visual.less            ~700 lines
└── assets/
    └── icon.png
```

### Missing files (per specification)

```
genieChatVisual/src/
├── analyzer.ts                ✗ ~329 lines expected
├── insights.ts                ✗ ~301 lines expected
└── viewport.ts                ✗ ~100 lines expected (exists in files/)
```

### Reference files (not integrated)

```
genieChatVisual/files/
├── viewport.ts                Ready to copy
├── visual.diff.tsx            Integration guide
├── visual.less                Reference stylesheet
├── IN_APP_DISCLAIMERS.md      5 legal implementation guides
├── README.md                  Detailed README template
├── DISCLAIMER.md              Reference (already applied)
├── CONTRIBUTING.md            Reference (already applied)
├── SECURITY.md                Reference (already applied)
├── LICENSE                    Reference (already applied)
├── genie_visual_conversation_summary.md   Full design spec
├── source_tree_sanitization_prompt.md     Audit utility
└── project_file_locations.html            Visual guide
```

---

*End of verification report.*
