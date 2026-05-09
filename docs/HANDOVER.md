# Technical Handover — Databricks Genie PBI Visual

> **Audience:** Next developer / LLM agent / review engineer picking up this codebase.
> **Format:** LIFO — newest sessions on top. Never reorder. Always append new sessions at **Session N + 1** above the previous top entry.
> **Legend (use these markers in every entry):**
> - `[NEW]` a file, API, setting, or behaviour that did not exist before
> - `[UPDATED]` existing thing whose behaviour or shape changed
> - `[REFACTORED]` internal reshape with no behavioural change
> - `[FIX]` bug fix (include the symptom)
> - `[REMOVED]` deleted / deprecated
> - `[ARCHIVED]` moved to `docs/archive/` (still on disk, out of root)
> - `[DOCS]` documentation-only change
> - `[OPS]` tooling / scripts / CI / git / smoke
> - `[TRIPWIRE]` gotcha that bit us — read before changing that area

---

### Session 76 — Beast-mode Cycle 47 (47.1 → 47.13): pipeline speed + reliability + Foundation Model path + live-test polish

**Live-test additions (47.8 → 47.13)** were driven by live-test feedback in PBI Desktop, all small, all verified in-session:

- **[NEW]** `genieChatVisual/src/visual.tsx` `<SqlTabs>` + `<SectionSqlPanel>` (cycle 47.8) — when a single Genie response carries multiple SQL queries (multiple `attachments[i].query.query`), the SQL panel renders a tab strip "Query 1 / Query 2 / …" above the highlighted `<pre>`. Single-query responses look identical to before. The Copy SQL icon grabs the ACTIVE tab, not just #1. Both the chat-tab message-level SQL view and the per-section AI Insights SQL panel use the same components.
- **[NEW]** `GenieMessage.sqlQueries: string[]` (cycle 47.8) and `InsightsStageTrace.sqls: string[] | null` carry the multi-query array; `sqlQuery` (singular) and `sql` continue to point at the first one for backward-compat callers (insightsCache, copy fallbacks).
- **[FIX]** `genieChatVisual/src/progressIndicator.tsx` (cycle 47.9) — collapsed-progress chip showed "Stage 1 of 7" while 3 stages were actually running concurrently (cycle 47.1's worker pool). Fixed with multi-active-index detection: 1 active → "Stage N of M" (unchanged); contiguous range → "Stages 1–3 of 7"; non-contiguous → "3 of 7 running" (defensive fallback). Plus `describeInsightsBatchPlan` rewritten to report "concurrency-3 worker pool, N stages" instead of the stale cycle-39 "batch plan 1-2-2-2" string.
- **[NEW]** Copy buttons (cycle 47.10) on the Diagnostics panel + Genie Queries panel — sister to the existing session-log Copy. Genie Queries' "Copy all" emits a structured per-query block: `[ts UTC] STATUS (Xs, N rows, type)` / `statement_id: ...` / pretty-printed SQL, separated by `────`. Reuses `flashCopy` so the "✓ Copied!" flash + execCommand fallback fire correctly under PBI Desktop's WebView2 clipboard sandbox.
- **[FIX]** `genieChatVisual/src/contextBuilder.ts` (cycle 47.11) — every Insights stage prompt was carrying the same dimension list TWICE (once under `## ACTIVE FILTERS (MANDATORY SCOPE)`, again under `[Power BI Context]`). Now when `buildMandatoryScope` will emit the list above, the `[Power BI Context]` body skips its own dimension loop and carries only the bound-measures line. Saves ~3-6 lines of redundant context per stage call. Truncation cap unified at 10 (was split 5/10).
- **[FIX]** `genieChatVisual/src/visualHelpers.ts` (cycle 47.12) — dropped the `[Guided Filters] - None applied` 2-line block when nothing is applied. The MANDATORY SCOPE block already documents the active dimensional scope; an empty Guided Filters section was pure noise repeated on every stage call.
- **[FIX]** `genieChatVisual/src/visual.tsx` (cycle 47.13) — per-section SQL panel was empty for sections whose data clearly came from a query, because cycle 47.2's conversation-reuse means Genie's follow-up message responses don't re-echo SQL even when the warehouse ran one. Per-Insights-run rolling cache (`lastSqlSeenInRun`) tracks the most recent SQL Genie attached to ANY stage's response; when a later stage's response has no SQL, fall back to the cache and stamp the trace with `sqlReusedFromTitle`. The new `<SectionSqlPanel>` shows a "Reused from `<title>`" note above the SQL when the fallback fired — honest about provenance, useful for debugging.
- **[OPS]** Build state at session close: vitest 1131/1131, jest 342/342, tsc clean, `pbiviz package` PASS, **287.2 KB** (under 350 KB cap). Sandbox `pbiviz.json` deployed 2026-05-09 23:10, cycle 47.13 redeployed 2026-05-10 01:29.
- **[TRIPWIRE]** Cycle 47.13 fallback rendering depends on `lastSqlSeenInRun` being updated as stages COMPLETE, not as they fire. With the cycle 47.1 worker pool's data-dependent completion order, the "source title" is whichever stage finished first AND had SQL, not necessarily the LOWEST-indexed stage. This is intentional — it reflects the actual conversation order Genie saw — but the displayed `Reused from <title>` may surprise viewers expecting `Reused from <Stage 1>` always.

---

### Session 76 — Beast-mode Cycle 47 (47.1 → 47.7): pipeline speed + reliability + Foundation Model path

**Summary:** Beast-mode cycle 47 broken into seven sub-cycles addressing AI Insights performance and quality across the visual + proxy. The throughline: Genie Agent Mode (Deep Research) is UI-only during public preview — verified definitively this session via direct probes against the public REST API + the internal `/ajax-api/` (403 Missing CSRF token confirms PAT-blocked). Workaround path landed: route reasoning sections through a Mosaic AI foundation-model serving endpoint with optional JSON-schema structured output. Six sub-cycles shipped end-to-end; one explicitly skipped as superseded.

- **[NEW]** `proxy/lib/foundationModelClient.js` (cycle 47.6+47.7) — pure-functions OpenAI-compatible client for Databricks Mosaic AI Model Serving foundation models (Llama 3.1 405B / Claude Sonnet 4.7). `callFoundationModel(databricksRequestFn, profile, options)` accepts the project's `databricksRequest` as a dependency injection so the module stays unit-testable while inheriting keep-alive, OAuth M2M, request-id propagation, error redaction, and 429 retry. Preset `RESPONSE_SCHEMAS` for `recommendedActions`/`risks`/`opportunities` give strict structured-output JSON schemas; `SECTION_RENDERERS` convert the parsed JSON back to the markdown shape the visual already renders. `tryParseJson` recovers JSON wrapped in ``` fences (some models still emit fences under structured output).
- **[NEW]** `POST /foundation/section` + `GET /foundation/health` endpoints in `proxy/server.js` (cycle 47.6+47.7) — same rate-limit + sharedKey posture as `/openai`/`/bedrock`. The handler picks a default system prompt per `sectionTitle` (action / risk / opportunity-tuned), routes through `callFoundationModel`, and when `useStructuredOutput=true` AND the section has a preset schema, sends structured output and renders the parsed JSON via `SECTION_RENDERERS`. Rejects non-foundation profiles to prevent accidental Genie hits.
- **[NEW]** `proxy/tests/foundationModelClient.test.js` (24 tests) and `proxy/tests/foundationRoute.test.js` (4 tests) — full coverage of the new module + endpoint.
- **[NEW]** `proxy/tests/insightsValidator.test.js` (19 tests) — closes a cycle-44 TODO; pins the JS validator's behavior to parity with the TS source of truth.
- **[UPDATED]** `proxy/server.js` (cycle 47.6) — added `FOUNDATION_MODEL_ENDPOINT` to `ENV_PROFILE_FIELDS` so deployments (Databricks Apps etc.) can configure the endpoint via env vars; exported `profileRegistry` so foundation-route tests can verify resolution paths.
- **[UPDATED]** `proxy/lib/insightsValidator.js` + `genieChatVisual/src/insightsStageValidator.ts` (cycle 47.5) — added semantic checks ON TOP OF the existing cycle-23/44 structural checks: RECOMMENDED ACTIONS now requires at least one item to cite a numeric impact; RISKS requires at least one bullet to cite a numeric magnitude; TRENDS upgraded from "any digit" to "≥2 numeric tokens"; DRIVERS requires at least HALF the items to cite metrics. New numeric-token regex covers currency prefixes, commas, decimals, and %/pp/K/M/B suffixes. Conservative floors so legitimately qualitative phrasing doesn't false-positive.
- **[UPDATED]** `genieChatVisual/src/visualHelpers.ts` (cycle 47.4) — added a worked CORRECT example to the hybrid RISKS prompt mirroring the cycle-46 pattern that boosted RECOMMENDED ACTIONS. RECOMMENDED ACTIONS already at ceiling (cycle 46); OPPORTUNITIES isn't in our prompt builder (author-defined).
- **[UPDATED]** `genieChatVisual/src/visual.tsx` (cycle 47.1) — replaced cycle-39's "stages 0+1 parallel, then sequential pairs with 2s pauses" with a concurrency-3 worker-pool fan-out. Eliminates `(N-2)/2` inter-batch idle cycles on the critical path (≥4s of dead time on a 6-stage pipeline).
- **[UPDATED]** `genieChatVisual/src/visual.tsx` (cycle 47.2) — single-flight conversation opener: all workers in the parallel pool now share ONE Genie conversation. The first worker to reach the upstream call wins a synchronous race and becomes the opener (`startConversation`); every other worker waits for the convId and posts via `sendMessage` on the same conversation. Collapses N start-conversation roundtrips into one and lets Genie retain context across stages within the run. Both hard-failure retry sites inside `runStage` route through the same shared `obtainMessage` helper. `withProxyOfflineRetry` extracted so opener and joiners share identical retry behaviour.
- **[UPDATED]** `genieChatVisual/capabilities.json` — declared the cycle-44 `insightsValidationRetryCount` and `showConnectorCompatibilityWarnings` properties that were missing from the capabilities mirror (settings.test.ts had been failing on this gap since cycle 44 shipped).
- **[UPDATED]** `genieChatVisual/tests/insightsStageValidator.test.ts` — pre-existing DRIVERS test had no metric values; cycle 47.5's semantic check correctly fails it. Updated test data to include metrics + added a paired test that pins the new semantic-failure path.
- **[UPDATED]** `proxy/config.example.json` — added `_foundation_model_example` profile shape with field documentation.
- **[CYCLE 47.3 SKIPPED]** Warmup-on-tab-click was originally planned to pre-open the conversation while context built. Cycle 47.2's single-flight opener already collapses the start-conversation cost to ONE call shared across all workers; warmup would add ~500ms of marginal value at non-trivial complexity cost (and `start-conversation` requires a real `content` field, so we can't pre-open without sending a real first message). Explicitly de-scoped.
- **[OPS]** Tests: visual TS validator 22/22, full proxy jest 342/342 (was 295 baseline → +19 insightsValidator + +24 foundationModelClient + +4 foundationRoute = 342). `tsc --noEmit` clean for visual.
- **[TRIPWIRE]** `cfg()` in `proxy/server.js` does NOT cache when `NODE_ENV=test` — every call re-reads + re-merges from disk + env. Tests cannot rely on in-memory mutations to `profileRegistry.get(name)`'s return value persisting; configure profiles via `PROXY_PROFILE_*` env vars instead. Cycle 47.6's tests learned this the hard way.
- **[TRIPWIRE]** Foundation Model endpoint name (e.g. `databricks-meta-llama-3-1-405b-instruct`) is now configurable via `PROXY_PROFILE_<NAME>_FOUNDATION_MODEL_ENDPOINT` env var in addition to `config.json`'s `foundationModelEndpoint` field. Both forms work; env wins on conflict.
- **[TRIPWIRE]** Genie Agent Mode (Deep Research) IS NOT REACHABLE FROM ANY PAT-AUTHENTICATED PATH. Confirmed via: (a) public REST API silently swallows `force_deep_research_planning` flag in body / `conversation_type` in body / `chat_type` in body / `mode` in body / `?ct=DEEP_RESEARCH` query string — all return 200 with Chat-mode behaviour; (b) `/ajax-api/2.0/data-rooms/` paths return 403 "Missing CSRF token" with PAT — DBAUTH cookie + CSRF token required; (c) all hypothetical public paths (`start-research`, `start-deep-research`, `start-agent-conversation`, `agent/...`, `research/...`, `start-reasoning`, `start-planning`) return 404; (d) `/api/2.0/preview/genie/` and `/api/2.1/genie/` namespaces return 404; (e) `databricks-sdk-py` source has no `deep_research` references; (f) Databricks docs explicitly state "During the Public Preview period, users can only submit Agent mode prompts through the Databricks UI." Cycle 47.6+47.7 is the alternative path that stays inside the Databricks ecosystem with PAT/SP auth.
- **[FOLLOW-UP]** Visual integration of the `/foundation/section` endpoint was deliberately scoped OUT of cycle 47. The proxy is a deployable, testable building block today; visual `runStage` per-stage backend dispatch + a settings UI to choose the foundation profile is the explicit next cycle (estimated 1-2 days, requires touching the entire `runStage` flow + a new Setup section).

---

### Session 75 — Beast-mode cleanup pass

**Summary:** Ran a compact beast-mode validation loop on top of Session 74. Cleaned the last production-polish blockers found by static review, then reran the full visual/proxy/build/smoke gates to confirm the Power BI custom visual remains release-ready.

- **[FIX]** `genieChatVisual/src/genie.ts` — removed the remaining `Math.random()` request-id suffix from the sibling proxy route helper and reused `createRequestId()`, keeping all visual-side request IDs on the crypto/monotonic path expected by the Power BI visual linter.
- **[UPDATED]** `genieChatVisual/src/metricRuleForm.tsx` and `genieChatVisual/tests/metricRuleForm.test.tsx` — polished the metric-rule editor copy by replacing emoji thresholds, gear/hourglass states, arrow-heavy quick-paste actions, and symbolic remove/read-only labels with plain professional wording.
- **[REMOVED]** `genieChatVisual/src/components/ChatTab.tsx` and `genieChatVisual/src/components/InsightsTab.tsx` — deleted unused placeholder component stubs that only contained "content will go here" scaffolding.
- **[OPS]** Validation: visual Vitest PASS (35 files, 1130 tests); proxy Jest PASS (9 suites, 295 tests); `pbiviz package --verbose` PASS with no linter errors; `build.ps1` PASS, package 280.4 KB; `smoke-full.ps1` PASS (11/11); `smoke-rls-ols.ps1` PASS with expected scope-only bypass verdicts.
- **[TRIPWIRE]** The Session 74 note about `ChatTab.tsx` / `InsightsTab.tsx` being placeholder files is now resolved by removal in this session.

---

### Session 74 — Progress streaming clarity + E2E quality loop

**Summary:** Follow-up to the progress indicator polish and end-to-end quality request. Kept collapsed progress useful by showing stage name, live streaming status, timer, and stage count together; then iterated through lint, tests, package, and smoke failures until the measurable gates were green.

- **[UPDATED]** `genieChatVisual/src/progressIndicator.tsx` and `genieChatVisual/style/visual.less` — collapsed progress headers now keep the semantic stage as the main label, append the live streaming status, show `Stage X of Y | m:ss`, and include a compact `Live` badge while running.
- **[FIX]** `genieChatVisual/src/genie.ts` — replaced `Math.random()` request-id suffix with `crypto.getRandomValues()` plus monotonic fallback, clearing the Power BI visual linter's insecure-random error.
- **[FIX]** `genieChatVisual/src/backend/connectorRegistry.ts`, `genieChatVisual/src/setupStep5.tsx`, `genieChatVisual/src/visual.tsx`, and `genieChatVisual/src/insightsPresetLibrary.ts` — cleared `pbiviz package --verbose` lint errors/warning from forbidden HTTP literal and stale ESLint directives.
- **[UPDATED]** `scripts/smoke-full.ps1` — replaced artificial `PING` / `ECHO` / `PONG` prompts with schema-relevant sales/HSE prompts, tightened false-positive detection for irrelevant answers, and moved the two-turn continuation smoke to deterministic default-profile sales questions.
- **[OPS]** Validation: visual Vitest PASS (35 files, 1130 tests); proxy Jest PASS (9 suites, 295 tests); `pbiviz package --verbose` PASS with no linter errors; `build.ps1` PASS, package 280.4 KB; `smoke-full.ps1` PASS (11/11); `smoke-rls-ols.ps1` PASS with expected scope-only bypass verdicts.
- **[TRIPWIRE]** A sandboxed `build.ps1` run can print post-package `EPERM: lstat 'C:\Users\rajes'` noise even after successful packaging. Elevated `build.ps1` completed cleanly; treat the sandbox EPERM as environment noise unless packaging itself fails.
- **[TRIPWIRE]** `genieChatVisual/src/components/ChatTab.tsx` and `InsightsTab.tsx` are currently untracked placeholder files in the working tree. They were not touched this session.

---

### Session 73 — Progress indicator polish

**Summary:** Polished the AI Insights / Chat progress indicator after user feedback that the expanded spinner/timeline showed decorative special characters. The progress surface now uses plain wording and CSS status markers so it reads cleaner in Power BI.

- **[UPDATED]** `genieChatVisual/src/progressIndicator.tsx` — expanded step rows now render CSS-drawn status markers instead of tiny SVG/glyph icons; live sub-status uses a plain hyphen separator and the step counter uses `|`.
- **[UPDATED]** `genieChatVisual/src/progressVocab.ts` and `genieChatVisual/src/visual.tsx` — progress/status labels now avoid ellipsis characters and approximate-symbol wording in the active spinner surfaces.
- **[UPDATED]** `genieChatVisual/style/visual.less` — added active/pending/done/failed CSS marker states, including dark-mode parity for completed and failed markers.
- **[OPS]** Validation: `npm.cmd test -- progressVocab visualHelpers` PASS (246 tests); `npm.cmd run typecheck` PASS.

---

### Session 72 — Setup readability and professional visual polish

**Summary:** Polished the Developer Tools Setup page for readability after user feedback that the page looked dense and visually hard to read. The pass keeps the existing progressive-disclosure behavior, SQL discipline, and AI-assisted/manual/preset separation, but makes the form hierarchy and controls feel more professional.

- **[UPDATED]** `genieChatVisual/style/visual.less` — normalized Setup typography, line-height, button/pill sizing, field inputs, focus rings, section cards, summaries, quick-task tiles, feature tabs, section callouts, SQL callouts, and AI-assisted panels.
- **[UPDATED]** `genieChatVisual/style/visual.less` — added responsive wrapping for Setup summaries, tab hints, toolbar rows, quick tasks, and connector-test controls so the drawer remains readable at narrower widths.
- **[UPDATED]** `genieChatVisual/style/visual.less` — added dark-mode parity for the newly polished Setup controls so dark theme does not fall back to low-contrast legacy surfaces.
- **[OPS]** Validation: `npm.cmd test -- setupStep5 setupStep5Validation setupDraft insightsPresetLibrary` PASS (175 tests); `npm.cmd run typecheck` PASS.

---

### Session 71 — Setup visible-copy punctuation polish

**Summary:** Broadened the Setup readability pass beyond dropdown options. Removed decorative emojis, glyph arrows, middle-dot separators, and em-dash-heavy wording from prominent headers, feature tabs, buttons, validation messages, SQL section controls, AI-assisted cards, prompt preview controls, and high-traffic helper text.

- **[UPDATED]** `genieChatVisual/src/setupStep5.tsx` — section headers now use plain labels such as `A. AI Insights authoring`, `B. Knowledge base (shared)`, and `D. Chat: multi-AI workspaces`; feature tabs now read `AI Insights setup` / `Chat setup` without colored-square emojis.
- **[UPDATED]** `genieChatVisual/src/setupStep5.tsx` — replaced icon-only or icon-led visible actions (`Copy JSON`, `Paste JSON`, `Export JSON`, AI suggest, preview, expand/collapse, move up/down, load/push workspace) with plain text.
- **[UPDATED]** `genieChatVisual/src/setupStep5.tsx` — cleaned common preview, helper, warning, and status strings to prefer commas, colons, pipes, and short sentences over decorative separators.
- **[UPDATED]** `genieChatVisual/tests/setupStep5.test.ts` — updated the multi-space disabled preview expectation to match the new plain-copy wording.
- **[OPS]** Validation: `npm.cmd test -- setupStep5 setupStep5Validation setupDraft insightsPresetLibrary` PASS (175 tests); `npm.cmd run typecheck` PASS.

---

### Session 70 — Setup dropdown copy polish

**Summary:** Polished Setup dropdown option labels after user noted special characters and spacing made selections unclear in the native Power BI dropdown menu.

- **[UPDATED]** `genieChatVisual/src/setupStep5.tsx` — replaced em-dash/ellipsis-heavy option labels with compact `Label: detail` wording for Authoring Mode, Domain picker, preset libraries, cache TTL, and auth mode dropdowns.
- **[FIX]** `genieChatVisual/src/setupStep5.tsx` — removed the remaining double-space in the 30-minute cache option and verified no `<option>` labels still contain em dashes, ellipses, or double spaces.
- **[OPS]** Validation: `npm.cmd test -- setupStep5 setupStep5Validation setupDraft insightsPresetLibrary` PASS (175 tests); `npm.cmd run typecheck` PASS.

---

### Session 69 — SQL entry visible outside Preset mode

**Summary:** Follow-up fix after user reported the SQL option was built but still not appearing. Root cause: the new SQL section callout lived inside Preset-only UI, so it disappeared whenever AI Insights authoring mode was AI-assisted or Manual.

- **[FIX]** `genieChatVisual/src/setupStep5.tsx` — added a SQL/section handoff panel directly under Authoring Mode whenever mode is not Preset. Authors now see "Need specific rendered sections or SQL-backed cards?" with actions to show the section editor or open SQL config.
- **[UPDATED]** The actual SQL section editor still remains in Preset mode, preserving the cleaner AI-assisted flow while keeping custom rendered sections and deterministic SQL discoverable from every mode.
- **[OPS]** Validation: `npm.cmd test -- setupStep5 setupStep5Validation setupDraft insightsPresetLibrary` PASS (175 tests); `npm.cmd run typecheck` PASS.

---

### Session 68 — SQL section discoverability + discipline preservation

**Summary:** Follow-up to the Setup UX pass after user noted the custom SQL configuration path was hard to find. Made deterministic SQL sections first-class in Section A while keeping Section H as the shared SQL discipline layer.

- **[UPDATED]** `genieChatVisual/src/setupStep5.tsx` — Custom Sections now shows a visible "Need exact numbers from SQL?" callout with direct **Add SQL section** and **Open SQL config** actions. This makes deterministic SQL-backed Insights cards discoverable without hunting inside the section-type dropdown.
- **[UPDATED]** `genieChatVisual/src/setupStep5.tsx` — Section H quick-task and summary text now read as "SQL data configuration" with CTE, forbidden tables, and deterministic SQL cards called out explicitly.
- **[FIX]** `genieChatVisual/src/setupStep5.tsx` — Paste JSON now preserves `kind:"sql"` custom sections, result render, and supported format metadata. SQL paste/save rejects DML/DDL keywords so SELECT-only discipline is still enforced before runtime.
- **[UPDATED]** `genieChatVisual/style/visual.less` — added responsive and dark-mode styling for the SQL-section callout.
- **[OPS]** Validation: `npm.cmd test -- setupStep5 setupStep5Validation setupDraft insightsPresetLibrary` PASS (175 tests); `npm.cmd run typecheck` PASS.

---

### Session 67 — Setup Section A mode-aware progressive disclosure

**Summary:** Reviewed the user screenshots of Developer Tools → Setup and simplified the AI Insights authoring experience. The best fit is mode-aware progressive disclosure: Preset, AI-assisted, and Manual are now separate flows instead of one dense blended form.

- **[UPDATED]** `genieChatVisual/src/setupStep5.tsx` — AI-assisted authoring mode now shows only the AI-assisted suggestion panel plus the synthesized preview. Domain picker, preset library, universal-stage editor, and custom-section editor are reserved for Preset mode so first-time authors are not forced through manual controls.
- **[UPDATED]** `genieChatVisual/src/setupStep5.tsx` — Preset parameter controls are now collapsed under "Advanced preset parameters" with a value count and reset action. Percent labels no longer duplicate the unit marker.
- **[UPDATED]** `genieChatVisual/style/visual.less` — added layout, dark-mode, and responsive styling for advanced preset parameters so labels, inputs, and descriptions do not run together.
- **[OPS]** Validation: `npm.cmd test -- setupStep5 setupStep5Validation setupDraft insightsPresetLibrary` PASS (175 tests); `npm.cmd run typecheck` PASS.

---

### Session 66 — Setup UX quick-task shortcuts + SQL guardrails demotion

**Summary:** Made the in-visual Setup page easier to navigate without changing persisted settings. Added task-first shortcuts near the top of Step 5 and demoted the SQL guardrails section from always-open legacy markup into the same collapsed advanced-section pattern as the rest of Setup.

- **[UPDATED]** `genieChatVisual/src/setupStep5.tsx` — added "Common tasks" shortcut buttons that jump to AI Insights tuning, Security posture, Chat spaces, Supervisor, Workspace sync, SQL guardrails, or Developer tools. Chat-only shortcuts are shown only when the Chat feature is enabled.
- **[UPDATED]** `genieChatVisual/src/setupStep5.tsx` — Section H now uses the standard `gn-setup-advanced-section` shell, shared affinity styling, section toolbar, and controlled open state. It starts collapsed by default instead of interrupting first-time authors between Security and Chat setup.
- **[UPDATED]** `genieChatVisual/style/visual.less` — added compact styling for the quick-task strip.
- **[OPS]** Validation: `npm.cmd test -- setupStep5 setupStep5Validation setupDraft` PASS (146 tests); `npm.cmd run typecheck` PASS.

---

### Session 65 — repo-level project review (assistant assessment)

**Summary:** Delivered a repository-level technical review focused on architecture, quality controls, operational risk, and next-step priorities. Added a standalone review memo with strengths, risks, and a 30-day action list.

- **[DOCS]** Added `docs/PROJECT_REVIEW_2026-05-08.md` with executive summary, strengths, risk analysis, and remediation priorities.
- **[DOCS]** No runtime/code-path changes; this session is assessment-only documentation.

---

### Session 64 — cycles 10-13 close, doc consolidation 39→19, theme unification, integrity audit, repo polish

**Summary:** Continued beast-mode burst from Session 63. Shipped cycles 10-13 covering Waves 36-44, a full doc consolidation, a deep wiring + integrity audit, and a typography/theme architectural unification. Session ends at `b16ca6d` with both branches synced and Release v2.0.0-forum-prep updated through cycle 13.

**Cycle 10 (`08e93ef`) — Wave 36 + Wave 37 + Wave 38** [3 parallel agents]
- **Wave 36 — Layered config precedence inversion**: proxy `resolveProfile` now resolves base config FIRST, then layers inline headers per `PROXY_INLINE_CREDENTIALS_MODE` mode flag (`off` / `fallback` / `override`). Auto-default decision tree: `WEBSITE_SITE_NAME` (Azure) or `PROXY_SHARED_KEY` set → `off`; else → `override` (preserves Wave 31 local-dev UX). Per-profile `acceptInlineOverride: false` opt-out. +20 jest cases.
- **Wave 37 — Viewer section picker**: new `insightsSectionVisibility.ts` + ⚙ Customize popover with checkboxes. `lockedOn` (HEADLINE always visible) + `userToggleable: false` (hide from picker) markers. localStorage persistence per-report via `${spaceId}|${assistantProfile}` key. In-memory fallback on quota/private-mode failure. +20 vitest cases.
- **Wave 38 — Setup access allowlist**: new `setupAccessControl.ts` + `setupAccessAllowedUsers` text field in SecurityGroup. Reads bound User Role measure for identity. Author-edit-mode bypass via `options.viewMode`. Honest-limitation banner: "UX gate, not authorization gate." +12 vitest cases.

**Cycle 11 (`47d4775`) — Wave 32.5 + Wave 40 + Wave 41 prep + Wave 42** [4 parallel agents]
- **Wave 32.5 — Parameterized presets** [FIXES SWOT $5000 HARDCODING FOOTGUN]: new `PresetParam` interface; 5 at-risk presets parameterized (swot-analysis, pareto-8020, anomaly-detection, bcg-matrix, finance-budget) with typed params + `{{params.X}}` token interpolation. New `interpolatePreset`, `defaultParamValues`, `sanitizeParamValue` helpers. +29 vitest cases.
- **Wave 40 — KB form-first redesign**: new `metricRulesEngine.ts` (417 LOC pure logic) + `metricRuleForm.tsx` (359 LOC card-per-rule editor). Replaces dual text+JSON drift with single source of truth. Drift detection on first-open with "Keep text" / "Keep JSON" advisory. Wave 22 sanitization on every form input. +35 vitest cases.
- **Wave 41 prep — AI metric-rule plumbing**: extended `InsightsConfigSuggestion.suggestedMetricRules?[]` with full source-attribution union. New `getSpaceMetadata` + `fetchSuggestedMetricRules` on GenieClient. New proxy route `POST /insights/suggest-metric-rules`. New `proxy/lib/metricRuleHeuristics.js` (12+12 keyword vocabularies). New `suggestMetricRules` orchestrator (LLM-first / heuristic-fallback / mixed). +17 jest cases.
- **Wave 42 — USERPRINCIPALNAME() bug fix**: `visual.tsx:326` was hard-wired `userMode: roleMode`, discarding bound `dataUserId`. New `resolveUserMode(roleMode, boundUserId)` precedence helper with full jsdoc; threaded `boundUserId` through `buildActiveSpaces` → `SetupPanel` → `SetupEditFlow` → `SetupStep5`. New "Currently bound: <email> (via measure)" preview chip in Section H. Reframed `sqlRlsHintEnabled.description` from disclaimer-style to feature-style. +6 vitest cases.

**Cycle 12 (`9260b52`) — Wave 41 UI + Product-tone audit** [2 parallel agents]
- **Wave 41 UI — AI Suggest panel for metric rules**: extended `AiAssistedSuggestionPanel` with metric-rules sub-panel (checkbox list, source tag, rationale, confidence, Apply selected / Skip). Pre-tick logic for confidence ≥ 0.75. Scrubbed merge through `migrateLegacy → rulesToProse/Json` with case-insensitive dedup. Async `onSuggestForCard` for per-card single-metric suggestions. +9 vitest cases.
- **Product-tone audit — PepPulse vocabulary**: rewrote `DISCLAIMER.md` with product-positive intro ("What PepPulse Does"). Replaced README `[!CAUTION]` with `[!NOTE]` reframe. FEATURE_GUIDE + MASTER_GUIDE subtitle "evaluating the tool" → "evaluating PepPulse". New `docs/PEPPULSE_VOCABULARY.md` (95 LOC) — vocabulary guide with PepPulse / the visual / the product / custom visual term-by-term table, "tool" avoid-list, voice & tone rules.

**Cycle 13 (`b16ca6d`) — DOC CONSOLIDATION + Wave 43 + Wave 44 + integrity audit + duplicate-toggle patch**
- **Doc consolidation 39 → 19 markdown files** (zero content lost): created `docs/INDEX.md` (NEW master navigator with audience-routed table), `docs/AUTHOR_GUIDE.md` (10 sources merged), `docs/ARCHITECTURE.md` (2 sources), `docs/ROADMAP.md` (7 sources including AGENDA + SOLUTION_BLUEPRINT_V1 from root), `docs/RELEASE.md` (2 sources), `docs/CONTINUITY.md` (5 sources). Moved `HANDOVER.md` from root → `docs/HANDOVER.md` (huge file, doesn't belong at root). README rewritten as 104-line front door. CLAUDE.md canonical-docs list updated. 27 source docs deleted via git rm. `scripts/llm_onboard.py` + `llm_wrapup.py` updated to new paths.
- **Wave 43 — Bullet bold + heading-demote fix**: FORMAT RULES emphasis contract injected into HEADLINE+KPI / TRENDS / RISKS / RECOMMENDED ACTIONS prompts (both legacy + hybrid pipelines + custom AI sections). Rules: bold NUMBERS not labels; never `### inside bullets`. New `demoteBulletStyleHeadings` pre-pass + `stripBulletInlineHeading` per-bullet defensive strip in `renderNarrative`. CSS belt-and-suspenders rule for `.gn-msg--assistant .gn-bubble li h1..h6 { font-size: inherit }`. +13 vitest cases.
- **Wave 44 — Power BI theme inheritance + per-element typography**: new `themeInheritance.ts` (243 LOC pure helper) with `buildPaletteCssVars`, `buildTypographyCssVars`, `planThemeWrites`, `applyThemeWrites`, `safeGetColor`. `update()` lifecycle reads `host.colorPalette` and injects CSS custom properties on visual root. 3 FontControl slices in AppearanceGroup (`headerTypography`, `bodyTypography`, `accentTypography`) each with FontPicker + NumUpDown + 2 ToggleSwitch. +23 vitest cases.
- **CYCLE-13 PATCH — Duplicate toggle consolidation**: Wave 44 agent shipped a NEW `inheritPowerBITheme` toggle next to the existing `useReportTheme`. Per user assessment-first feedback ("the Theme toggle already present, do an assessment before writing separate wiring"), patched to ONE toggle. Deleted `inheritPowerBITheme` ToggleSwitch + interface field + capabilities.json registration + projection entry. Updated `useReportTheme` description from "inherits Power BI report theme colours" → "inherits Power BI report theme colours AND fonts (header / body / accent typography)."
- **Integrity audit (read-only)**: new `docs/AUDIT_REPORT_CYCLE_13.md` covering all 14 waves end-to-end. Verdict: 0 critical breakages, 14/14 waves verified. 5 suspicious findings logged (theme-toggle duplication FIXED in cycle 13; 4 deferred). 3 orphan/dead-code candidates flagged. 16 broken doc cross-refs caught and FIXED via sed sweep across 7 surviving consolidated docs.
- **Universal typography pin** [architectural decision per user "either we define or it flows from PBI theme - period"]: visual.less universal pin block forces font-family + font-size inheritance across all rendered AI content surfaces. Pin uses `var(--gn-font, ...)` so PBI theme can override via Wave 44 path while still defaulting to brand standard.

**Cumulative across Sessions 62-63-64 (cycles 1-13):**
- vitest: 874 → **1109** (+235)
- jest: 152 → **295** (+143)
- build: 239.6 → **270.7 KB** (still under 350 KB cap; lazy chunks for xlsx + html2canvas emitted separately, not bundled)
- 13 cycle commits + 13 .pbiviz uploads to Release
- Both branches always synced
- 39 → 19 markdown files (consolidated)

**[TRIPWIRE]** Cycle 10 Wave 36 layered precedence: `useReportTheme` is now the SINGLE source of truth for theme inheritance (covers BOTH colours AND fonts as of cycle 13). Don't add another toggle for the same intent — extend this one's description and wire new behaviour through `settings.useReportTheme.value`.

**[TRIPWIRE]** Cycle 13 Wave 44 theme inheritance: `themeInheritance.ts` uses a plan-then-apply pattern (`planThemeWrites` returns `{set, remove}` lists; `applyThemeWrites` executes them). Critical for OFF-mode toggle correctness — without explicit `removeProperty` on flip-OFF, previously-injected vars would stay on the element and the LESS fallback chain couldn't recover the brand defaults. If you add new theme-bound CSS vars, follow the same plan/apply discipline.

**[TRIPWIRE]** Cycle 13 doc consolidation: 27 source docs were merged into 5 combined files. `MASTER_GUIDE.md` is a forum-prep snapshot (intentionally NOT updated to use the new merged links — it's a point-in-time artifact). All other consolidated docs had their cross-refs repaired. If you write a new doc, link to the merged target (e.g., `[X](AUTHOR_GUIDE.md#part-3-section-h-deep-dive)`) not the deleted source.

**[TRIPWIRE]** Cycle 13 typography pin: `visual.less` has a universal pin block forcing `font-family: inherit !important` on all child elements inside `.gn-shell`, `.gn-bubble`, `.gn-insights-content`, etc. (excluding code/pre/kbd/samp). This defeats browser UA stylesheets that apply different family/size to `<strong>`, `<h1>-<h6>`, etc. Don't override font-family on individual elements without checking that the override survives the `!important` (you'll need `!important` to defeat ours).

**Open backlog (cycle 14+):**
- `darkMode` × `useReportTheme` interaction matrix docs (LOW-MED)
- `brandFontFamily` ↔ Wave-44 FontControls overlap (LOW-MED)
- `tsconfig.module=esnext` assertion test (Wave 25 tripwire) (LOW-MED)
- `multiSpaceCount` interface-vs-storage type lie (LOW)
- Brand color/font format-pane fields not in Setup tab (expose or retire) (LOW)
- Wave 37 viewer section picker direct test coverage (LOW)
- Wave 45: Custom SQL as 4th Authoring Mode dropdown option (UX surfacing)
- Live testing in PBI Desktop via `docs/AUTHOR_GUIDE.md` Part 8 (Live Test Checklist)
- Azure App Service deployment via `docs/AUTHOR_GUIDE.md` Part 9 (Azure Deployment Guide)

---

### Session 63 — beast-mode cycles 6-9, 7 parallel agents across Wave 31 / 32 / 33 / 35 / IDEA-040 / IDEA-044 / Tier B + forum-prep package + GitHub Release

**Summary:** Massive beast-mode burst across multiple parallel agent tranches. Shipped Wave 31 v0.1 (proxy inline-credentials), Wave 32 Phase 1 + Phase 2 (full onboarding wizard with real validate + per-backend fields + retry UI + prefill), Wave 33 (trend-pill consistency + fuzzy aliases), Wave 35 Phase 1-3 (Custom SQL Authoring Mode end-to-end with section-kind discriminator + editor + executor + KPI/Table/Chart renderer), IDEA-040 Phase 2 (Bedrock InvokeModel + retry-on-bad-SQL + INFORMATION_SCHEMA introspection), IDEA-044 Phase 2 (PNG + Excel lazy-loaded export dropdown), Tier B Days 2-4 (OAuth M2M test hardening + SP-identity SHA-256 hashing). Forum-prep package: FEATURE_GUIDE + ANALYTICS_DOMAIN_TAXONOMY + INSIGHTS_SECTION_TAXONOMY + PEPPULSE_NARRATIVE_AUDIT + WAVE_32/35_SPEC + UX_RESEQUENCING_AUDIT + QUALITY_METHODOLOGY + LIVE_TEST_CHECKLIST + AZURE_DEPLOYMENT_GUIDE + COMPETITIVE_COMPARISON.csv/.xlsx + PRESENTATION.pptx + MASTER_GUIDE.md/.docx (single combined 9-part reference, ~127 KB). Created GitHub Release v2.0.0-forum-prep with 10 attached artifacts. **vitest 874 → 962 (+88) · jest 152 → 258 (+106) · build 239.6 → 254.5 KB.** Both branches at `1467b86` (cycle 8) → cycle 9 lands as the next commit.

**Cycle 6 (`f5e6ee0`) — forum-prep quick wins:**
- Gateway/MCP descriptor labelled "(preview)" — closes audit demo risk #1
- 3 ghost domains added to dropdown (Strategic Analysis / Financial Analysis / Quality / Risk)
- Settings double-space typo fixed
- Section name collision warning (custom section named TRENDS now triggers warn at validation)
- Viewer-facing Scope pill in header (Section H CTE / Section C forbidden columns / row filter active)
- Cold-start aware ProxyProbingBanner (switches "Checking proxy…" → "Waking up the proxy…" at 3s elapsed)
- Broken AI Insights "⤓ CSV" button removed per user feedback
- New `docs/QUALITY_METHODOLOGY.md` — closes "70→99% unmeasured" demo risk
- Section A vs B label correction across 3 audit docs
- `docs/PepPulse_Overview.docx` committed

**Cycle 7 (`eb88638`) — 4 parallel agents shipped Wave 31/32/33/35 P1:**
- **Wave 31 v0.1** — proxy `extractInlineCredentials` + visual `attachInlineCredentialsHeaders` for X-Databricks-Host/Token/Space-Id headers. Author can now run end-to-end without editing `proxy/config.json`. +131 LOC, +18 jest cases.
- **Wave 32 Phase 1** — `setupWizard.tsx` (499 LOC) with state machine + 4 step components + mount-gating. `wizardDismissed` setting added. Stub validate (Phase 2 wired real). +918 LOC, +9 vitest cases.
- **Wave 33** — trend-pill consistency: fuzzy aliases (YoY%/Change vs Plan/QoQ/MoM), neutral-fallback pill with dotted underline cue, `disableTrendPills` opt-out per custom section. +254 LOC, +11 vitest cases.
- **Wave 35 Phase 1** — section-kind discriminator (`sqlSection.ts`), `normalizeSection` legacy compat, `validateSqlSection` pre-save gate, cache prefix bumped v5→v6, `sqlHash` field, `SQL_SECTION_CACHE_TTL_MS` (4h vs 30min). +363 LOC, +17 vitest cases.

**Cycle 8 (`1467b86`) — 3 parallel agents shipped Wave 35 P2+P3 / IDEA-044 P2 / Tier B Days 2-4:**
- **Wave 35 Phase 2 + Phase 3** — Custom SQL Authoring Mode end-to-end. Section-type dropdown ("AI prompt" | "SQL query deterministic"), SQL textarea + Test Query button + format controls, SqlSectionRenderer (KPI / Table / Chart variants), proxy `/sql/preview` + `/sql/explain` routes with Section H CTE auto-prepend, Wave 22 sanitization, Wave 30 cycle 4 redaction. ~1100 LOC + 33 new tests. **Closes the "AI variance" demo risk** by giving authors a deterministic numbers path that stacks with Section H CTE governance.
- **IDEA-044 Phase 2** — PNG + Excel + CSV unified "Export ▾" dropdown. PNG via lazy-loaded html2canvas (2× retina). Excel via lazy-loaded SheetJS (sheet-per-table + Provenance sheet). Bundle strategy: html2canvas (148 KB) + xlsx (412 KB) emitted as separate webpack chunks NOT in main .pbiviz. **Honest sandbox caveat documented:** lazy import() rejects in PBI Desktop (chunks can't be served) → friendly toast. Works in any future hosting model that serves side chunks. Mirrors Wave 25 sql-formatter pattern. +830 LOC, +23 vitest cases.
- **Tier B Days 2-4** — OAuth M2M test hardening (16 real tests vs 2 placeholder) + SP-identity SHA-256 hashing for audit logs (sp:abc123def456) + 401-invalidation wired into supervisor + confidence routes. +985 LOC, +50 jest cases.

**Cycle 9 (this commit) — Wave 32 P2 + IDEA-040 P2 + save-reminder toast:**
- **Wave 32 Phase 2** — real Validate hookup (createBackend → testConnection → testQuestion mirroring SetupPanel), per-backend field rendering driven from `connectorRegistry.ts` (each backend shows ONLY its required fields), retry UI on validation failure with `inferFailureHint` (timeout="proxy may be cold-starting"; 401="PAT may be invalid"; CORS="host not in allowlist"; empty="no response"), prefill from existing partial settings via `draftFromSettings`. +290 LOC setupWizard.tsx, +85 LOC visual.tsx, +13 vitest cases.
- **IDEA-040 Phase 2** — Bedrock InvokeModel variant (Anthropic Messages-format payload, Titan/Llama fallbacks) + retry-on-bad-SQL with syntactic-error gate (auth/permission errors blocked from retry, single retry only) + INFORMATION_SCHEMA auto-introspection (6h TTL, LRU cap 50). New `proxy/lib/bedrock.js` (221 LOC), `proxy/lib/schemaIntrospector.js` (179 LOC), extended `proxy/lib/llmOrchestrator.js` (+86 LOC). +28 jest cases. SigV4 cut-over deferred (legacy RAG still uses inline path; new code exports both — future migration after KB smoke-test).
- **Save-reminder toast** — first-time-after-Apply Changes per session, addresses live-user feedback that PBI's two-step persistence (host.persistProperties → Ctrl+S) is non-obvious. Auto-dismiss 12s + "Got it" button. Keyboard hint with styled <kbd> tags for Ctrl+S. Light/dark theme + forced-colors media block. +29 LOC visual.tsx, +65 LOC LESS.

**Forum-prep package (Cycle 5-6 prelude + Cycle 7-9 shipments):**
- `FEATURE_GUIDE.md` (+ .docx) — comprehensive feature walkthrough with 18-row Domain table + 22-row Section archetype table (each row cited)
- `ANALYTICS_DOMAIN_TAXONOMY.md` — research-backed canonical taxonomy with 14 cited sources (APQC PCF, Bersin People Analytics, HIMSS, OECD, OEE.com, ITIL 4, Microsoft Fabric Industry Solutions)
- `INSIGHTS_SECTION_TAXONOMY.md` — 22-archetype canonical library with 13 cited sources (Minto Pyramid, BLUF, SWOT/Humphrey, BCG/Henderson, OKR/Doerr, AARRR/McClure, RFM/Hughes, Pareto/Juran, IBCS/Hichert, Few)
- `PEPPULSE_NARRATIVE_AUDIT.md` — honest claim-by-claim verdict with stage advice
- `WAVE_32_SPEC.md` (~10 dev-days) and `WAVE_35_SPEC.md` (~7-8 dev-days)
- `UX_RESEQUENCING_AUDIT.md` — feature ordering recommendations
- `QUALITY_METHODOLOGY.md` — what we measure / don't / will
- `LIVE_TEST_CHECKLIST.md` — 24 numbered tests for PBI Desktop verification
- `AZURE_DEPLOYMENT_GUIDE.md` — ready-to-paste Cloud Shell commands for F1 free tier hosting
- `COMPETITIVE_COMPARISON.csv` (+ .xlsx) — 10-column matrix vs Power BI Q&A / Copilot / Tableau Pulse / ThoughtSpot / Looker / Databricks Genie standalone / generic ChatGPT plugins. Includes per-tool caveats and honest positioning.
- `PRESENTATION.pptx` — 16-slide leadership deck with Value/Impact/Learning + Brightspots/Hotspots framing
- `MASTER_GUIDE.md` (+ .docx) — single combined 9-part reference (~127 KB DOCX)

**GitHub Release v2.0.0-forum-prep:** created at https://github.com/onerkm-in/DwD_for_BI/releases/tag/v2.0.0-forum-prep with 10 attached artifacts (.pbiviz + all docs + presentation + xlsx). Cycle 9 .pbiviz uploaded as the latest asset.

**[TRIPWIRE]** Cycle-7 Wave 31 inline-credentials path: visual sends X-Databricks-Host/Token/Space-Id headers when in proxy mode AND all 3 are filled. Proxy `extractInlineCredentials` builds a transient profile when all 3 are present post-sanitization; otherwise falls back to named-profile lookup. `sharedKeyMiddleware` still gates everything; tokens never leak to audit logs. If you add a new cost-bearing route that uses `databricksRequest`, the inline path automatically applies — no per-route wiring needed.

**[TRIPWIRE]** Cycle-7 Wave 32 wizard gating: shows ONLY when `!isConfigured && !settings.advanced?.wizardDismissed && activeGenieConfig?.spaceId == null`. Don't move the gating predicate into `SetupPanel` — it would re-evaluate every parent re-render. Currently lives in `visual.tsx` render-gate which is the right boundary.

**[TRIPWIRE]** Cycle-8 Wave 35 SQL section dispatcher uses an in-memory Map for results (4h TTL via `SQL_SECTION_CACHE_TTL_MS`). Results rehydrate within the same iframe session but NOT across page-switch (deferred to a future "v2" cache integration). If you add a new SQL-section consumer, share the same dispatcher state — don't add a parallel Map.

**[TRIPWIRE]** Cycle-8 IDEA-044 Phase 2 lazy chunks: `html2canvas` and `xlsx` ARE emitted as separate webpack output files but NOT bundled in the .pbiviz. PBI Desktop's visual sandbox cannot fetch them at runtime → buttons surface a friendly LazyLoadError toast. Web embed / SaaS portal hosting CAN serve them and the buttons work with zero code change. Don't try to inline these into the .pbiviz (eager mode balloons to 433 KB, over the 350 KB cap).

**[TRIPWIRE]** Cycle-8 Tier B SP-identity hash is unsalted by design — deterministic across processes for log grouping. A targeted attacker with a known SP clientId can confirm presence in logs by recomputing the hash. Documented privacy/utility trade-off; do not "fix" by adding a salt without considering log-analysis use cases.

**[TRIPWIRE]** Cycle-9 IDEA-040 Phase 2 SigV4 cut-over deferred: `proxy/lib/bedrock.js` exports both `bedrockRetrieveAndGenerate` (extracted) AND `bedrockInvokeModel` (new), but `proxy/server.js` legacy RAG path still uses its inline implementation. They're byte-identical today; future migration to the lib export should be done after a smoke test against a live Bedrock KB.

**Tests:** vitest 874 → 962 (+88: 17 sqlSection + 23 insightsExporters + 15 sqlSectionRenderer + 9 setupWizard P1 + 13 setupWizard P2 + 11 trend-pill); jest 152 → 258 (+106: 18 inlineCredentials + 16 oauthM2m extension + 22 spHashing + 18 sqlPreviewRoute + 14 llmOrchestrator + 14 schemaIntrospector + 4 misc).

**Build:** 239.6 KB → 254.5 KB main bundle (lazy chunks emitted separately).

**Live testing NOT done** — full PBI Desktop verification deferred to next session. `LIVE_TEST_CHECKLIST.md` has 24 numbered tests covering cycles 4-9. Estimated 60-90 min when next session resumes.

---

### Session 62 — Wave 30 cycles 2-5 + 5 iterative beast-mode shipments (5 commits, 14 fixes in cycle 5 alone)

**Summary:** Continued live-test iteration on Setup tab + AI Insights, then ran two beast-mode cycles (4-agent audits each). Shipped Wave 30 cycles 2-5: provenance-footer vertical-text fix + Section H docs (cycle 2), Header Icon picker with 6 SVG presets (cycle 3), direct-mode error UX + multi-line bubble + Wave 22-30 doc tripwires (cycle 4), and a 14-fix triage from cycle 5's 4-agent audit covering Setup UX / Insights cache / Proxy security / a11y. **vitest 867 → 874 (+7 net) · jest 152 → 152 · build 236.7 → 239.6 KB.** Both branches synced. Proxy /health 200 + X-Request-Id end-to-end roundtrip live-confirmed mid-session.

**Commits (chronological):**
- `1fbc241` feat(wave30): Show/Hide Visual Header toggle (settings.showHeader, default ON).
- `c3ad469` fix(wave30-cycle2): provenance-footer toggle vertical-text fix (gn-toggle-row + helpBody pattern); new docs/SECTION_H_SQL_CONFIGURATION.md (~261 lines, 8-row coverage matrix + 3 worked examples + 6-step live-test runbook).
- `f2dac6f` feat(wave30-cycle3): Header Icon picker — 6 inline-SVG presets (chat / sparkle / brain / bolt / chat+sparkle / none) wired through capabilities.json + settings.ts + visual.tsx.
- `c73d45b` fix(wave30-cycle4): direct-mode error UX + multi-line bubble + Wave 22-30 doc tripwires.
  - genie.ts: PAT shape validation (must start with 'dapi'); new mapDirectStatusToMessage() with friendly + sanitized 401/403/404/429/5xx mapping; CORS-aware xhr.onerror.
  - visual.less: .gn-msg--user .gn-bubble white-space:pre-wrap + word-break:break-word so multi-line user prompts render correctly.
  - CLAUDE.md: new "Tripwires from Waves 22-30 (Sessions 56-62)" section with 7 load-bearing constraints.
  - docs/ARCHITECTURE_DESIGN.md: row 294 Tier B OAuth M2M updated planned→shipped.
  - docs/REPORT_AUTHOR_GUIDE.md: "What's New (Waves 22-30 — May 2026)" one-liner per wave.
- `6702d12` beast-mode(wave30 cycle5): 14 addition-only fixes from 4-agent audit.
  - **Setup UX (4)**: Section H validator (was hard-wired []) now flags WITH-prefix / trailing-semicolon / undocumented {{tokens}} / {{role}}-vs-rlsHint mismatch. Dirty badge compares against edit-session baseline (captured on SetupEditFlow mount via useState(()=>...)) — eliminates false alarm on every modal open. Forbidden-tables preview tells truth about post-sanitization count via inline IDENTIFIER_RE mirror. Multi-space slot inputs + supervisor endpoint trim whitespace+NBSP on blur.
  - **Insights cache+perf (3)**: CACHE_PREFIX bumped v4→v5 with new schemaHash field (djb2 of sorted measure+dimension keys) — closes silent-stale-cache footgun where swapping bound fields silently served OLD output. Inter-batch 2s pause now surfaces "Pacing requests…" status. localStorage write failures log WARN instead of swallowed catch.
  - **Proxy security (3)**: `_databricksRequestOnce` error path strips Bearer / dapi[hex] / Authorization-header echoes (defence in depth). X-Request-Id propagated downstream via optional 5th arg through databricksRequest — wired into start-conversation + message-send. `/admin/*` rate-limited + admin endpoint + sharedKeyMiddleware now use `crypto.timingSafeEqual` instead of plain !== for shared-key compare.
  - **A11y (3)**: Chat composer textarea aria-label + aria-describedby pointing to hidden Enter/Shift+Enter hint. Chat conversation gn-chat-area now role="log" + aria-live="polite". Windows High Contrast / forced-colors @media block adds borders to controls + Highlight focus outlines + forced-color-adjust:none on semantic status dots.

**Live validation mid-session:**
- Section H smoke test: POST `/assistant/conversations/start` with full Section H prefix returned conversation_id `01f1482098a71826a0327170a6f0c783` SUBMITTED. CTE preamble joined into the Genie message, not bypassed.
- Proxy /health probe: HTTP 200 + 6 profiles + X-Request-Id round-tripped end-to-end (visual → proxy → echo).
- Header icon picker: 6 options work, "None" cleanly hides the icon span.
- Provenance footer: long secondary label moved into helpBody popover; vertical-text rendering eliminated.

**Open follow-ups (deferred per cycle-5 triage):**
- **Insights #3+#4 (partial-cache slot)**: persisted partial outputs on stage failure with per-stage prompt-hash invalidation; would let stages 1-3 survive when stage 4 returns empty. Bigger surface than addition-only — separate session.
- **Setup #5 (Section G push-confirm)**: top-N modified labels inline + workspace-ID type-to-confirm gate.
- **Proxy #4 (/confidence req.on('close'))**: client-disconnect guard for the NDJSON stream. Single-file MEDIUM.
- **Proxy #5/#6/#7**: x-genie-target-host audit log, structured auditLog on cost-bearing routes, env-driven CORS allowlist.
- **A11y #4 (disabled-state contrast)**: opacity:0.32/0.38 fails WCAG 1.4.11; needs explicit color/background overrides on .gn-send:disabled / .gn-header-tab:disabled / .gn-pill:disabled.
- **A11y #5 (Setup modal aria-modal + Esc)**: Import-JSON + Diff-vs-defaults dialogs lack aria-modal + Escape listener + focus management.
- Tier B Days 2-4 (real fetch-mocked OAuth tests + audit log SP-identity hashing).
- IDEA-040 Phase 2 (Bedrock variant + retry-on-bad-SQL + INFORMATION_SCHEMA).
- IDEA-044 Phase 2 (PNG/Excel via lazy-loaded html2canvas + SheetJS).

**[TRIPWIRE]** `CACHE_PREFIX` bumped v4→v5 — every existing localStorage entry from Session 61 and earlier is invalidated on first read. Authors will pay one fresh pipeline run after this deployment.

**[TRIPWIRE]** `req.requestId` now flows DOWNSTREAM to Databricks for /assistant/start-conversation and /assistant/.../messages routes only. Other routes (/warehouse, /supervisor, /space-fetch, /openai, /bedrock) still don't propagate. If you add a new cost-bearing route, pass `req.requestId` as the 5th arg to `databricksRequest()` so the Wave 28 correlation chain isn't broken on day one.

**[TRIPWIRE]** Setup-tab dirty badge baseline is captured on SetupEditFlow MOUNT (via useState init function). Don't move the baseline-capture into SetupPanel — that would re-snapshot every time the parent re-renders, defeating the point. SetupEditFlow only mounts when isEditing flips true; that's the right mount boundary.

**Tests:** vitest 874/874 (21 files); jest 152/152 (3 suites). The CACHE_PREFIX parity test uses `_internals.CACHE_PREFIX` so it survived the v5 bump without edits.

**Build:** 236.7 KB → 239.6 KB (+2.9 KB total across 5 cycles).

---

### Session 61 — beast-mode 4-agent audit + Wave 29 (3 fixes shipped, 2 Phase 2 plans filed)

**Summary:** 4 fresh investigation agents (Setup tab unsaved-changes / IDEA-040 Phase 2 prep / IDEA-044 Phase 2 prep / i18n locale-pass-through quick-win) reported 4 actionable items + 2 detailed multi-day implementation plans. Shipped 3 addition-only fixes in Wave 29; the 2 multi-day plans (IDEA-040 Bedrock + IDEA-044 PNG/Excel) filed for next session with file paths + LOC + tests. **vitest 858 → 867 (+9 net) · jest still 152 · build 236.7 KB.** Both branches synced at `ddee641`.

Earlier in session: shipped Wave 28 cycle 4 CORS fix (`cb2faf2`) — proxy's `Access-Control-Allow-Headers` was missing `X-Request-Id` after Wave 28 added it to outbound visual XHRs, causing PBI Desktop browser to reject the preflight and surface false "Proxy Offline" errors. Fix: appended `X-Request-Id` to Allow-Headers + added Expose-Headers. Verified via `curl -I -X OPTIONS` returning 204 with the header in the allowed list.

**Commits:**
- `cb2faf2` — Wave 28 cycle 4: proxy CORS Allow-Headers + Expose-Headers must include X-Request-Id (self-inflicted regression from Wave 28).
- `ddee641` — Wave 29: 3 addition-only fixes:
  - **i18n locale helpers** (`visualHelpers.ts`) — three new exports `formatNumberLocale` / `formatDateLocale` / `formatTimeLocale` thread an explicit BCP-47 locale through to `Intl.*`. Detected-locale fallback memoised; graceful degradation on invalid locale. New `__resetDetectedLocaleForTest` for hermetic tests. Foundation for the broader 14-call-site migration — call sites can now adopt one at a time without further infra work.
  - **Setup unsaved-changes badge** (`visual.tsx`) — yellow advisory above Apply/Cancel footer renders only when one or more fields are customised vs declared defaults. Reads "⚠ Unsaved changes — N field(s) customised — click Apply Changes to save, or Cancel to discard." `aria-live="polite"`. Powered by new `countCustomisedTotal()` export in `setupStep5.tsx`.
  - **Per-section reset confirm modal** (`setupStep5.tsx`) — section-level Reset button now opens a confirmation dialog mirroring the existing reset-all pattern. Skips modal entirely when section has zero customised fields. Closes the "one misclick destroys 20min of work" defect.

**Phase 2 plans filed (deferred to next session, ~30h combined):**
- **IDEA-040 Phase 2 (15h)** — Bedrock variant via `InvokeModel` (RetrieveAndGenerate is KB-coupled, wrong shape) + retry-on-bad-SQL (single-retry, syntactic-error gate) + `INFORMATION_SCHEMA` auto-introspection with 6h TTL cache. New `proxy/lib/schemaIntrospector.js` (60 LOC), extends `llmOrchestrator.js` (+65 LOC), new route `/bedrock/conversations/start` (+70 LOC in server.js). +8 jest cases. Zero breaking changes to Phase 1 happy path.
- **IDEA-044 Phase 2 (15h)** — PNG via lazy-loaded `html2canvas` (mirrors Wave 25 sql-formatter pattern, captures `gn-insights-section` card at 2× retina scale) + Excel via lazy-loaded SheetJS (single-sheet workbook, auto-width columns, provenance footer) + unified dropdown toolbar pill replacing the CSV-only button. +6-8 vitest cases.

**Open follow-ups:**
- Tier B Days 2-4 (real fetch-mocked OAuth tests with module.exports, 401-invalidation wiring at all call sites, audit log SP-identity hashing).
- 14 user-facing `.toLocaleString()` call sites can now migrate to the new locale helpers — incremental work, ~1.5h to grep-and-replace + verify.
- High-contrast `@media (prefers-contrast: more)` rules — 1 day polish from Session 60 i18n+a11y agent.
- Modal close → return-focus to trigger across remaining 4 modals.

---

### Session 60 — beast-mode 4-agent audit + Wave 28 (1 commit, 9 fixes, +2 net tests)

**Summary:** Fresh 4-agent parallel audit (Setup tab UX / proxy hardening / i18n+a11y / observability+errors) reported 47 findings. Shipped 9 addition-only fixes covering all 5 HIGH proxy/observability items + 4 MEDIUM items in one focused commit. Live-verified the X-Request-Id correlation flow via `curl -I` against the restarted proxy.

**Commit:**
- `0d08357` Wave 28 — proxy hardening + observability + Section H char counter:
  - **Rate-limit /feedback + /history (HIGH)** — both write-heavy paths were missing `rateLimitMiddleware`. Closed.
  - **401-driven OAuth cache invalidation (HIGH)** — SP-secret rotation was looping with stale token for up to 5min. Now `errorStatusFromDatabricks` calls `invalidateOAuthCacheForProfile` on 401.
  - **SQL error info-disclosure redaction (HIGH)** — column/table/schema/view/database identifier names redacted with `[redacted]` before propagating to viewers.
  - **OAuth fetch timeout (10s) + Azure OpenAI fetch timeout (30s) + Bedrock fetch timeout (30s) (MEDIUM)** — `AbortSignal.timeout()` on all three. Stops proxy-thread hangs under upstream stalls.
  - **OAuth cache LRU cap (MEDIUM)** — `OAUTH_CACHE_MAX = 1000` + LRU eviction. Prevents unbounded memory growth in multi-tenant deployments.
  - **Graceful SIGTERM/SIGINT (MEDIUM)** — server tracks active HTTP instances + closes them gracefully (max 30s) on signal. Stops dropping in-flight requests during K8s rolling updates.
  - **X-Request-Id correlation (HIGH)** — visual mints `pbi-{ts}-{rand}` per request; proxy middleware echoes it back in response + writes it into every audit log line. Server-minted `srv-*` fallback when client omits. Closes the cross-system tracing gap.
  - **PII redaction extension (HIGH)** — `redactFeedbackPayload` now strips emails + phone numbers in addition to tokens. Typed labels: `[REDACTED-TOKEN]` / `[REDACTED-EMAIL]` / `[REDACTED-PHONE]`.
  - **Section H sqlCtePreamble char counter (MEDIUM)** — live counter `{count} / 5,000 characters`, turns amber past 4500, red at cap with "(cap reached — further input ignored)" suffix. aria-live=polite.

**Live validation:** Proxy restarted; `curl -I http://127.0.0.1:8787/health` returns server-minted X-Request-Id header. `curl -I -H "X-Request-Id: pbi-test-12345"` echoes the client ID verbatim.

**Tests:** jest 150 → 152 (+2 net for email + phone PII redaction). vitest unchanged at 858/858 (Wave 28 was mostly proxy + UI additions, not new visual logic). Existing redaction tests updated to match new typed labels.

**Open follow-ups (deferred per agent priority):**
- Setup tab unsaved-changes indicator + per-section reset confirmation (Setup-UX HIGH from this audit) — agent may have over-stated; parent modal likely owns Save. Verify in next live test.
- i18n architecture (~6-8 weeks, full rollout) — locale pass-through for numbers/dates is a 1-day quick win that could ship soon if a non-EN-US market materialises.
- RTL CSS logical properties — 2-3 days bulk find-replace if Arabic/Hebrew customers materialise.
- Tier B Days 2-4 (real fetch-mocked OAuth tests with explicit module.exports, audit-log SP identity hashing).
- IDEA-040 Phase 2 (Bedrock variant + retry-on-bad-SQL + INFORMATION_SCHEMA auto-introspection).
- IDEA-044 Phase 2 (PNG/Excel/PDF beyond CSV).
- High-contrast `@media (prefers-contrast: more)` rules — 1 day polish.
- Modal close → return-focus to trigger pattern across the 5 modals (only 1 of 5 has it).

**[TRIPWIRE]** `req.requestId` is set by the X-Request-Id middleware (mounted before all routes). Adding a route that bypasses Express middleware chain (e.g., low-level `http.createServer` handler) loses correlation. The middleware is idempotent — calling it twice on the same request just preserves the first ID.

**[TRIPWIRE]** OAuth cache LRU eviction uses `Map.keys().next().value` (insertion-order). Don't change to `Set` or any other unordered collection — eviction would become non-deterministic.

---

### Session 59 — beast-mode 4-agent audit + Wave 26-27 (3 commits, +16 net tests)

**Summary:** Live test surfaced the recurring RECOMMENDED ACTIONS data-dump bug (Wave 26 prompt + renderer-side detector landed). Then beast-mode 4-agent parallel audit (renderer drift / ACTIONS prompt regression / supervisor + multispace gaps / test-coverage gaps) reported 31 findings across HIGH+MEDIUM. Cycles 2 + 3 shipped 8 addition-only fixes. **vitest 842 → 858 (+16) · jest still 150 · build still 236 KB.** Both branches synced on GitHub at `b48e331`.

**Commits (chronological):**
- `afc3fd0` Wave 26 — RECOMMENDED ACTIONS data-dump defence (prompt + renderer two-pronged). Three new ✗ FORBIDDEN worked examples in the ACTIONS prompt (TRENDS narrative leakage / data-dump leakage / numbered ≠ actionable). New `IMPERATIVE_VERBS` whitelist + numbered-item parser in renderSectionBody. Yellow advisory badge when section has list items but zero start with imperative verb. ADDITION-ONLY: original body still renders.

- `22ff192` Wave 27 — 5 HIGH addition-only fixes from agent audit:
  - **Chat-table pills**: GenieTable was calling inlineFormat without metricRules → Return Rate / Days-to-Ship pills silently reverted to physical-direction in chat-tab Genie response tables. Wave 24 only fixed Insights tables. Now metricRules threads through GenieTable props.
  - **Cache governance**: Insights cache fingerprint missing 6 governance fields (Wave 22 + Section H). Toggling forbidden columns / CTE preamble while cached run was visible silently returned OLD non-governed output. +6 fingerprint segments + 8 parity tests.
  - **Custom-stage authorPrecedence**: customStages prompt assembly was missing the authorPrecedence contract that HEADLINE/TRENDS/RISKS/ACTIONS all carry. Author number-format conventions were silently ignored in custom sections.
  - **ACTIONS detector polish**: precedence reversed (ACTIONS now wins over assumption-only); +19 verbs added (Negotiate / Execute / Establish / Validate / Trial / Sunset / Migrate / Refactor / Communicate / etc.); list-marker regex widened to also accept `1:` `(1)` `[1]`; bold-unwrap fixed (was eating bolded verbs); adverb-prefix window expanded 4→5 words.

- `b48e331` Wave 27 cycle 3 — 3 MEDIUM addition-only fixes:
  - **SQL formatter race**: lazy-load completion notifier (`subscribeSqlFormatter` + version counter) so "View SQL" panels re-render with prettified SQL when chunk lands. Closes the "first SQL view stays unformatted forever" bug.
  - **Supervisor + Insights UI banner**: dismissible yellow banner above Insights content on first supervisor-mode launch in a session (was log-only). Authors who never open dev modal now see the perf advisory.
  - **Multi-space slot inherit warning**: ⚠ badge in Compare-grid column header when a non-primary slot's spaceId silently inherited from primary (label set but spaceId blank). Title attribute explains the cause + fix path.

**4 agents reported 31 findings total**, classified HIGH/MEDIUM/LOW. This session shipped 8 addition-only fixes covering all 4 HIGH items + 4 MEDIUM. Remaining LOW items deferred (compare-mode KPI tile overflow at narrow widths, provenance-footer "default" duplication in compare, structured-JSON LLM response-format note, RISKS/HEADLINE/TRENDS ✗ examples parity).

**Open follow-ups (deferred, not blockers):**
- Tier B Days 2-4 (real fetch-mocked OAuth M2M unit tests, 401-invalidation wiring, SP-identity audit log hashing).
- IDEA-040 Phase 2 (Bedrock variant + retry-on-bad-SQL + INFORMATION_SCHEMA auto-introspection).
- IDEA-044 Phase 2 (PNG/Excel/PDF exports beyond CSV).
- LOW polish from agent audit: KPI-tile compare-grid overflow guard, structured-JSON ACTIONS response-format, RISKS/HEADLINE/TRENDS ✗-example parity.

**[TRIPWIRE]** `composeInsightsSettingsFingerprint` field order is locked by the parity test (`tests/insightsCache.test.ts`). Reordering — including the 6 new Wave 27 governance fields at the tail — requires bumping `CACHE_PREFIX` to invalidate every cached entry on existing user installs. Don't reorder; only append.

**[TRIPWIRE]** Wave 26/27 ACTIONS detector: precedence MUST stay ACTIONS-first, assumption-only-second. The data-dump pattern is more specific and gives the author a more actionable retry message. Reversing precedence re-opens the agent-flagged badge clash.

---

### Session 58 — beast-mode full-backlog sweep (3 commits, Waves 23-25 + Tier B Day 1 + IDEA-040 scaffold + IDEA-044 MVP)

**Summary:** Cleared every item the user agreed to address from the Session 57 backlog (item 12 PBI Embedded Tier C parked per direction). 3 atomic commits + final push. Bundle dropped 309.9 → 234.3 KB (−24%) from sql-formatter lazy-load. **vitest 754 → 842 (+88 net) · jest 112 → 150 (+38 net) across both sessions.** Both branches in sync on GitHub at `a321c68`.

**Commits (chronological):**
- `2a42c44` Wave 24 — trend pill metric direction. Lower-is-better metrics (Return Rate, Days-to-Ship) now show ▼ as green/▲ as red while keeping the glyph physical. New helpers metricNameBeforePill (heuristic noun-phrase extractor before each pill) + pillColorClass (resolves color via getMetricTone, falls back to physical when no rule matches). Threaded metricRules through inlineFormat → renderNarrative → renderSectionBody. Author-emitted emoji 🟢/🔴 stays literal — explicit semantic signal isn't re-interpreted. +15 tests.

- `f3ce16e` Cycle 6 batch — Wave 23 multi-space Compare view + Wave 25 sql-formatter lazy-load + 3 polish + stale-code drops:
  - **Wave 23**: new "Compare all" toggle pill in space-tab strip (insights tab + 2+ spaces only). When on, AI Insights renders all spaces side-by-side in an auto-fit responsive grid (min 360px per col). Empty columns show "No Insights yet" placeholder. New CSS: gn-insights-compare-grid, gn-insights-compare-col, gn-bubble--compare, gn-space-compare-toggle.
  - **Wave 25**: sql-formatter lazy-load via dynamic `import()` with webpackChunkName: "sql-formatter". Bundle 309.9 → 233.5 KB (**−76.4 KB / −24%**). Eager kick-off via setTimeout(0) warms the chunk so users almost never see the unformatted-fallback path. tsconfig: added `"module": "esnext"` to unlock TS support for dynamic imports.
  - **Polish**: cell-pill warn/good/bad contrast bumped to WCAG AA (#7a4f00 / #147230 / #971a1a, font-weight 700); preset-dropdown menu got full WAI-ARIA Menu pattern (auto-focus first item, Arrow/Home/End cycling, Esc + click-outside close + return-focus); compact-mode CSS @media (max-width: 480px) fallback for first paint.
  - **Stale-code**: dropped verified-safe `void setDraftField` and `void onPhase1; void onPhase2; void payload` markers — function args remain in signatures (load-bearing); only the unused-suppression voids removed.

- `a321c68` Cycle 7+8+9 — IDEA-044 CSV export MVP + IDEA-040 SQL grounding scaffold + Tier B Day 1:
  - **Cycle 8 (IDEA-044 Phase 1, complete)**: New `genieChatVisual/src/exportHelpers.ts` with full RFC-4180 CSV escaping, pipe-table extractor, BOM-prefixed download trigger via Blob + a.download, safe-filename builder (60-char cap, FS-hostile chars stripped), provenance footer (`# Generated by UniBridge AI · Source: <profile> · Section: <name> · Exported: <iso-date>`). New "⤓ CSV" pill in the AI Insights toolbar exports the first data table from the current Insights run. +22 vitest tests. Pure client-side, no new npm dep, ~3 KB bundle impact.
  - **Cycle 7 (IDEA-040 Phase 1, scaffold)**: Two new proxy lib modules: `proxy/lib/sqlExecutor.js` (Databricks SQL Statement Execution wrapper with 90s deadline + truncation flag + isSelectOnly guard using the same per-keyword Wave 22 regex), `proxy/lib/llmOrchestrator.js` (orchestrateGroundedAnswer pipeline: schema+question → LLM-for-SQL → fence extract → SELECT-only enforce → execute → narrative prompt with 100-row sample cap → LLM-for-narrative → Genie-shape response). Wired into `/openai/conversations/start` as feature flag (`profile.mode === "analytics"` + `profile.schemaContext`). Existing chat-only profiles unaffected. +22 jest tests cover all 7 happy/sad path scenarios. Phase 2 (Bedrock variant + retry-on-bad-SQL + warehouse INFORMATION_SCHEMA auto-introspection + paginated >10K result sets) deferred — agent estimated 8-12 days end-to-end.
  - **Cycle 9 (Tier B Day 1)**: Extended `resolveDatabricksOAuthToken` to support per-profile credentials (`profile.authMode === "oauth-m2m"` + `profile.clientId` + `profile.clientSecret`) ahead of the existing env-var path. Added single-flight pattern (concurrent token-fetch requests share one /oidc/v1/token round-trip via shared refreshPromise). Bumped early-refresh window 1min → 5min. New `invalidateOAuthCacheForProfile` helper (caller integration deferred to Day 2). config.example.json: added `_oauth_m2m_example` profile template (production SP pattern with full doc note) + `_openai_analytics_example` template (Cycle 7 wiring). +8 jest tests pin contract; Day 2 work to add explicit module.exports for the helper so it can be tested in isolation with full single-flight + cache + 401-invalidation coverage.

**Live PBI Desktop walk-through deferred to next session — user requested live testing as the explicit gate before further code.**

**Open follow-ups (deferred, not blockers):**
- IDEA-040 Phase 2 (Bedrock variant + retry-on-bad-SQL + INFORMATION_SCHEMA auto-introspection + paginated results): ~8 days agent estimate, currently 1 day shipped as Cycle 7.
- IDEA-044 Phase 2 (PNG via html2canvas, Excel via SheetJS, full-Insights PDF via server-side Chromium): ~5-7 days agent estimate.
- Tier B Day 2-4 (explicit module exports for unit testing, 401-invalidation wiring at all databricksRequest call sites, audit log SP-identity hashing, full Day 2-4 commits per the agent's plan): ~2-3 days remaining of original 4-day estimate.
- Tier C (PBI Embedded sidecar for true SSO): parked per user direction; revisit only when a paying customer with a compliance gate forces it.

**[TRIPWIRE]** `proxy/lib/sqlExecutor.js isSelectOnly` MUST mirror `genie.ts DML_RE` (Wave 22). If one is updated, the other must follow — they share the per-keyword followup pattern that prevents CREATED_AT/UPDATED_BY identifier false flags. Drift between the two re-introduces wrong-banner UX OR silent DML execution risk.

**[TRIPWIRE]** `tsconfig.json` now sets `"module": "esnext"` (was unset, defaulted to commonjs for target es2022). Required by Wave 25 dynamic `import()`. Reverting to commonjs breaks the lazy load AND re-introduces the 76 KB bundle bloat AND fails the build with TS1323.

---

### Session 57 — beast-mode 5-cycle iterative hardening (Wave 22 + 19 commits + 51 net new tests + live PBI MCP probes)

**Summary:** Five-cycle iterative fix sprint driven by 6 fresh investigation sub-agents (security audit, test-coverage gap, UX/design, performance, a11y, renderer correctness, supervisor + multi-space gap, stale-code verification). All fixes ADDITION-ONLY per user direction — no feature deletion. Live validation at every cycle: real proxy roundtrip via `/assistant/conversations/start`, real PBI Desktop model probe via PBI MCP (`localhost:56223`, model `DwD_PBI_Demo`), real DAX evaluation of the User Role / User Identity measures.

**Commits (chronological):**
- `8718881` Wave 22 hardening: prompt-injection sanitisation (newlines/control chars stripped from all free-text fields, identifier-list strict regex validation drops anything that doesn't look like a SQL identifier), template-var SQL meta-char escape (quotes/semicolons/comment markers + bare SQL keywords stripped from substituted role values, capped at 64 chars), length caps (CTE 5KB, row filter 1KB, lists 2KB, role 64ch), tightened DML regex (per-keyword required followups so CREATED_AT / UPDATED_BY / DROPDOWN identifiers no longer false-flag). +41 new vitest tests (754 → 795). Live roundtrip green.
- `16a9da2` Cycle 3 — 8 addition-only fixes from UX+perf+a11y triple-agent audit: adaptive Genie poll backoff (300ms→5s exp, replaces fixed 2s — fast queries snappier, slow queries cut proxy load ~60%); GenieClient.getScopePrefix() memoization keyed on 7-field fingerprint (skips re-sanitization when config stable); bounded confidenceLog at last 50; FieldRow auto-injects htmlFor + id + aria-describedby (CRITICAL a11y fix — closes WCAG 1.3.1 label-association gap); dark-theme code-textarea focus contrast (outline + offset for WCAG 1.4.11); detectDmlKeyword() exposes matched verb so banner says "Detected DROP statement" instead of generic message; Section H code-textarea visual code-affordance (left accent stripe + tint + maxLength=5000); sanitization-aware hint text + helpBody popovers on all 3 Section H fields with before/after examples; template-var insert buttons (+{{role}} / +{{currentDate}} / +{{year}}) above CTE textarea with cursor-position insertion. +10 new vitest tests for detectDmlKeyword (795 → 805). Live roundtrip green.
- `669de90` Cycle 5 — 6 addition-only fixes from renderer + supervisor + stale-code triple-agent audit: governance-prefix doc-comment in proxy `runLocalSupervisor()` documenting that the visual prepends prefix and proxy must forward verbatim (audit's "missing fanout governance" claim was incorrect — the propagation IS correct, just undocumented); supervisor synthesis prompt-injection sanitization (helper answers wrapped in fenced code blocks + `[MANDATORY]`/`[Context]` markers neutered + embedded fences escaped, defending the synthesis LLM from helper-driven directive injection); empty-section incomplete badge in renderer (detects assumption-only response = the recurring CATEGORY PROFITABILITY bug, renders inline yellow info badge above the partial body, original content still rendered so no info loss); supervisor + AI Insights one-time-per-session warning (logged to session log, not intrusive — explains 3.5min+ pipeline latency and recommends single-space profile for Insights); section heading toUpperCase normalization (1-line fix for case-drift consistency); conservative dead-import cleanup (getKBChatHint + parseOrgRules removed from visual.tsx — verified still load-bearing in visualHelpers.ts).

**Live PBI MCP validations executed this session:**
- Connected to localhost:56223 (DwD_PBI_Demo)
- Model stats: 8 tables / 17 measures / 0 RLS roles
- Listed all 17 measures including the Security folder ones (User Role, User Identity)
- Read DAX expressions: `User Role` = `SWITCH(TRUE(), USERPRINCIPALNAME() = "onerkm@gmail.com", "admin", "viewer")`; `User Identity` = `USERPRINCIPALNAME()`
- Live DAX EVALUATE: returned `role=viewer, identity=RAJESH\rajes` (current PBI Desktop user) — confirms the {{role}} substitution path has a real driving measure to bind to
- 4× live roundtrip via /assistant/conversations/start across all 3 cycles, each returned real Genie conversation_id + message_id + status SUBMITTED

**Test counts (final):** vitest **805/805** (was 754 — +51 net), proxy jest **112/112**, tsc clean, `.pbiviz` **309.5 KB** (under 350 KB cap), smoke battery 9/11 (T5 + T10 = HSE-profile-irrelevance fails, not algorithmic defects, pre-existing).

**Architecture decisions captured this session (in addition to code):**
- `docs/ARCHITECTURE_DESIGN.md` Page 5 added: Enterprise Deployment Topology — federated per-BU proxies (NOT single centralized) is the recommended default for ≥2 BUs, with committed Azure SKUs (App Service Premium v3 P1V3, Key Vault Standard, App Insights workspace-based, Front Door Standard, Log Analytics, Storage Account, Azure DevOps/GitHub Actions for CI/CD) and an explicit "what we do NOT use" list (Azure Functions ruled out for cold starts + execution timeouts + streaming, Container Apps as overkill, AKS as too much overhead, API Management as latency-without-gain, Cosmos/SQL as proxy-is-stateless). Cost worked example: 5 BUs / 5K users ≈ $289K-321K Year 1 fully-loaded, ~$58-64/user/year.
- `docs/REPORT_AUTHOR_GUIDE.md` extended with Recommended Security Setup (No-SSO Production) — 5-step layered posture: Service Principal OAuth M2M → UC grants → Section C runtime governance → Section H SQL CTE preamble → viewer role surrogate via {{role}} substitution.
- Backlog item IDEA-044 logged in AGENDA.md: rich export/download (PDF / Excel / CSV / PNG) parked low priority pending design discussion (server-side vs client-side rendering trade-off).

**[TRIPWIRE]** Wave 22 sanitization is load-bearing: removing or weakening `sanitizeIdentifierList`, `sanitizeTemplateValue`, `sanitizeInstructionText`, or the per-keyword DML regex re-opens documented prompt-injection / SQL-meta-char-escape vectors. Tests in `genieChatVisual/tests/security.test.ts` (Wave 22 block, ~lines 410-680, 87 cases total) regression-trip on any weakening. The `__wave22_internals` export is test-only — do not consume from production code.

**[TRIPWIRE]** `proxy/server.js` `runLocalSupervisor()` MUST forward `content` verbatim to every helper. The visual prepends the runtime governance prefix at `genie.ts:752` (`getScopePrefix()`); reformatting or stripping content in the proxy silently weakens the governance contract for all multi-space queries. The doc-comment at the top of `runLocalSupervisor` makes this load-bearing.

**Open follow-ups (deferred polish, not blockers):**
- Wave 23: Multi-space "Compare" view toggle (60min, agent's recommendation #7) — show all space responses side-by-side in a flex grid when authors want to spot disagreements without tab-switching.
- Wave 24: Trend pill metric-direction context propagation (25min, agent's renderer #2) — pass metricName through inlineFormat → applyTrendPill so Return Rate / Days-to-Ship pills tone-invert correctly (currently use glyph-only direction).
- Wave 25: sql-formatter lazy-load (~40-80 KB bundle savings) — still outstanding from prior session.
- Tier B proxy upgrade: OAuth M2M Service Principal flow (3-4 days) — documented in `docs/REPORT_AUTHOR_GUIDE.md` and `docs/ARCHITECTURE_DESIGN.md` but not yet implemented in `proxy/server.js`.
- Live-test all 18 Session 56 + 14 Session 57 changes in PBI Desktop with a real screen reader.

---

### Session 56 — multi-wave fix sprint (12 commits, 18 waves) — visual + a11y + perf + rebrand + measurement

**Summary:** Iterative fix sprint driven by 6 audit sub-agents (prompt / contextBuilder / renderer / supervisor / heavy-lifting / regression watchdog) plus 4 follow-on agents (UX-design / performance / a11y / feature-preservation) plus 2 cleanup agents (stale-code log / Genie→AI rebrand). Brutal smoke battery v2 (50 questions × medium/high/ultra/cross/strategic/adversarial) reached **93% OK rate post-fixes** with 0 hallucinations / 0 clarify leaks / 0 false-positive flags. Feature-preservation audit confirmed **24/24 prior features intact + 7 new additions verified**, zero regressions across the night.

**Commits (in order):**
- `ea77f72` Wave 3-7 multi-wave: ratio gate + multi-space aggregation toggle, F4+F5 RECOMMENDED ACTIONS prompt reorder (direction-consistency + period-scoping hoisted), FieldHelp viewport-clamped JS positioning, hint rewrites Sections A/B/D/E/G to clarify AI Insights vs Chat decoupling, theme tokens replacing hard-coded purples/reds.
- `c2ac7bf` Wave 8 [FIX a11y CRITICAL]: tab strip role=tablist + role=tab + aria-selected + arrow-key cycling + tabpanel wiring (was plain buttons with class state).
- `12321f6` Wave 9 [PERF]: hoist `inlineFormat`'s 12-group regex to module scope (was recompiled per call — hundreds of compiles per Insights render).
- `e69e8ef` Wave 11 [FIX a11y CRITICAL]: dev-tools modal role=dialog + aria-modal + Esc handler + focus-on-open + return-focus-to-trigger.
- `edebe3d` Wave 12 [FIX a11y]: reveal-token aria-pressed; partial-failure banner role=status → role=alert.
- `3368776` [REFACTOR rebrand]: ~80 user-facing string-literal renames "Genie" → "AI" / "AI workspace" / "AI4PBI" across visual.tsx + setupStep5.tsx + settings.ts. **DELIBERATELY UNCHANGED**: TS identifiers (GenieClient, GenieMessage, GenieVisualSettings), settings property names (genieFields, genieTextInstructionsJson, sendContextToGenie — these are persisted in capabilities.json and renaming would orphan user data), file paths (./genie, ./genieSpaceSync), HTTP headers (X-Genie-Key), REST paths (/api/2.0/genie/spaces/...), code comments documenting the upstream Databricks Genie product. Includes [NEW] `docs/STALE_CODE_LOG.md` from sub-agent #12 — candidate items for human review during final integration cleanup.
- `e3c94e8` Wave 14 [FIX a11y CRITICAL]: htmlFor + id + aria-required on all 6 connection inputs + new `.gn-sr-only` utility for screen-reader-only "(required)" text.
- `0994a7c` Wave 15 [FIX a11y CRITICAL]: dedicated sr-only `aria-live="polite" aria-atomic` span for AI Insights stage progress — SRs now announce each stage transition (was effectively invisible for long-running async UI).
- `901a3d0` Wave 16 [FIX a11y]: `:focus-visible` ring on `.gn-header-tab` + `.gn-space-tab` (global rule had excluded them).
- `e46e78d` Wave 17 [PERF]: `settingsSignature = JSON.stringify(opSettings)` wrapped in `useMemo` (was running on every App render including 15s nowTick + 1s busy tick).
- `ecbd0c2` Wave 18 [FIX a11y CRITICAL + UX]: trend-pill light-mode contrast bumped to ~5.4:1 / ~5.7:1 (#147230 / #971a1a) + font-weight 600; dropped dashed border between header rows that stacked visually with header bottom border.

**Critical context fix (lightweight-mediator principle, per user direction):**
- `contextBuilder.ts` now sends measure NAMES only by default (`Bound measures (server-side aggregation): Sales, Profit, Profit Margin`) — respects single-space Genie + supervisor's authoritative server-side aggregation. Eliminates the recurring "Profit Margin: 4.37% diverges from computed 12.73%" defect that poisoned every downstream stage. Multi-space mode (no upstream agent) opts in via `includeAggregatedMeasures: true` and gets the rich metadata line (`avg of N rows; per-row range X..Y`).

**Feature gates added/refined:**
- AI Insights pill coloring inverted: `SECTIONS_WITHOUT_TREND_PILLS` denylist (RECOMMENDED ACTIONS / ACTIONS / NEXT STEPS) — pills now fire by default in EVERY other section (REGIONAL BREAKDOWN, CATEGORY MIX, OPPORTUNITIES, etc.).
- `gn-shell--light` class added on root so light-mode pill colors actually fire (was missing).
- Auto-retry on Proxy Offline: 6 attempts × 2s delay, "Waiting for AI Proxy…" status during retries.

**Test state:** vitest **754/754** (added 4 new contextBuilder ratio + multi-space gate tests + 1 ratio-detection test), proxy jest **112/112**, tsc clean, `.pbiviz` **303.2 KB** (under 350 KB cap).

**Brutal smoke battery v2** (`scripts/brutal_smoke_v2.py`): 50-question battery across 6 complexity bands × 4 prompt styles × randomized profile routing × 2-worker concurrent + 429 backoff. Final OK rate **53/57 = 93%**. 4 fails = 2 supervisor strategic 180s timeouts (S01/S03) + 2 adversarial proxy timeouts (A01/A04/A06 out-of-scope) — not algorithmic defects.

**Sub-agent reports (filed for next session reference):**
- `docs/STALE_CODE_LOG.md` — 112-line candidate-for-removal log (imported-but-unused symbols, dead React branches, stale Session-N comments, etc.). Nothing deleted yet; review during integration.
- 9 other audit transcripts in agent task files; key findings folded into commits above.

**[TRIPWIRE]** `databricks-agents/supervisor/agent.py` was edited tonight (mandatory routing language + keyword-anchored tool descriptions + prompt-injection resistance block) but **REVERTED** to its pre-Session-56 state at session close. Rationale: the deployed Mosaic AI Supervisor Agent is owned by a different team in production scenarios — visual repo shouldn't dictate that prompt. Local agent.py is reference/documentation only.

**Open follow-ups (deferred polish, not blockers):**
- a11y: contrast bumps on remaining cell-pill warn variant; menu keyboard pattern for preset dropdowns.
- perf: sql-formatter lazy-load (~40-80 KB savings); bounded `confidenceLog` + per-space maps; adaptive Genie poll backoff (currently fixed 2s).
- UX: CSS media-query fallback for compact mode (currently JS-resize-observer-only); monochrome SVG tab icons.
- Live-test all 18 waves in PBI Desktop with a real screen reader before declaring a11y "done".

---

### Session 54 — IDEA-040 connector registry + real Mosaic AI Supervisor Agent live + Stop button + cache hygiene

**Summary:** Day-long session covering three major arcs:
1. **Real Mosaic AI Supervisor Agent deployed end-to-end** — built `databricks-agents/supervisor/` (agent.py with manual LangGraph StateGraph + ChatAgent wrapper + GenieAgent tools, deploy notebook, log_and_deploy.py). Worked through five rounds of dependency/auth/registration/permission gotchas to get v10 live and serving 5/5 fusion-question smokes. Final v10 uses `databricks-gpt-oss-120b` (higher TPM than 405b for multi-tool agent loops). Auth: explicit user PAT injected via env vars (option 3) — Mosaic OBO auto-auth doesn't reliably propagate to Genie spaces in this workspace.
2. **IDEA-040 connector registry** — closes G1-G7 from the first-final-build review. Single `ConnectorDescriptor` per backend declares label/noun/fields/health/factory/streaming. Setup form gains connector status panel + Test Connection button. Real BedrockBackend / OpenAIBackend implementations (subclass shared ProxyChatBackend). Proxy gains SUPERVISOR_TYPES strategy registry, real-supervisor SSE streaming branch (synthetic events), PAT security warning at startup.
3. **Live-testing fixes** — content sanitizer (empty `****` strip, section dedup, stage-scope enforcement), proxy ChatAgentResponse unwrap + empty-content sentinel, font-rendering fix (`transform: translateZ(0)` removed from `.gn-shell` so Windows ClearType engages), cache prefix bumped v2→v3→v4, Stop button on Insights with cache-clear-on-stop, supervisor stage label pre-seed.

Open follow-ups (next session):
- **PBI Service-only font softness** — Desktop fix landed (commit `5cf8a8b`), Service still soft. Audit `transform`/`filter`/`backdrop-filter`/`will-change` on text-bearing containers below `.gn-shell`. Memory note saved at `memory/feedback_pbi_service_font_smoothness.md`.
- **IDEA-041 backlog** — per-question Chat-vs-Agent Genie mode toggle (gated on Databricks API supporting request-level mode override).
- **True per-stage token streaming for Insights supervisor** — first attempt caused 8-min hang; reverted to non-stream path. Future re-attempt needs careful XHR boundary handling + timeout safety.
- **Prompt tightening** — HEADLINE arithmetic (saw `0.12 (12%)` redundancy), TRENDS pp delta math (showed `-0.01pp` instead of `-0.69pp`).

Test counts at session close: vitest 752/752, jest (proxy) 112/112, pbiviz 294.1 KB.

Files added (full diffs in commits below):
- `[NEW]` `databricks-agents/supervisor/{agent.py, log_and_deploy.py, deploy.ipynb, requirements.txt, README.md, config.example.env}`
- `[NEW]` `genieChatVisual/src/backend/connectorRegistry.ts`
- `[NEW]` `genieChatVisual/src/backend/connectorUiHelpers.tsx`
- `[NEW]` `genieChatVisual/src/backend/proxyChatBackend.ts`
- `[REFACTORED]` `BackendFactory.ts`, `OpenAIBackend.ts`, `BedrockBackend.ts` (5-line subclasses now)
- `[UPDATED]` `proxy/server.js` (strategy registry, SSE supervisor branch, PAT warning, ChatAgentResponse unwrap)
- `[UPDATED]` `setupStep5.tsx` (connector status panel + Test Connection button)
- `[UPDATED]` `visual.tsx` (Stop button, supervisor stage label pre-seed, label pass-through fix, scope enforcement wiring)
- `[UPDATED]` `rendering/contentSanitizer.ts` (`stripEmptyEmphasis`, `dedupeSections`, `enforceStageScope`)
- `[UPDATED]` `style/visual.less` (font-rendering fix)
- `[UPDATED]` `insightsCache.ts` (v3→v4 prefix, `clearAllInsightsCache` helper)
- `[UPDATED]` `proxy/config.json` (synthesis endpoint, type=supervisor profile)
- `[UPDATED]` `docs/FEEDBACK_TRACKER.md` (IDEA-041)

Last commit at session close: `1b62285` (cache cleared on Stop + v3→v4 bump).

---

### Session 53.AA — IDEA-023 phase 3 close (BackendFactory dispatch — plug-and-play architecturally complete)

**Summary:** Closes the 3-phase BackendAdapter migration. Visual no longer instantiates GenieClient directly; all 5 call sites now go through `createBackend(config)`. Adding a new connector (Bedrock, OpenAI, Fabric Copilot) is now: new file + new factory case. Zero visual.tsx changes. 1 commit.

**`src/backend/BackendFactory.ts` (`7693513`):**
- `[NEW]` `createBackend(config) → AnyBackend` — dispatches on `connectionMode`. Today every mode resolves to GenieClient (which still switches internally on connectionMode); future commits add per-mode files (real BedrockBackend when IDEA-019 lands, etc.).
- `[NEW]` `connectorKindFor(config) → "single-space" | "supervisor"` — for callers needing the shape distinction up front.

**`src/backend/BackendAdapter.ts` AnyBackend refinement:**
- Was a union (`SingleSpaceBackend | SupervisorBackend`) which TypeScript narrowed to common-surface only — that hid `getHome` and `startSupervisorStream` from callers despite GenieClient implementing both. Now an intersection where single-space methods are required, supervisor-only methods are optional, BackendExtras are optional. Reflects runtime reality.

**`src/visual.tsx` — 5 sites swapped:**
- `clientMap` (per-space adapter map) — `Map<SpaceKey, AnyBackend>`
- proxy health probe
- profile listing in setup
- connectivity check
- test question

**3-phase migration complete:**
| Phase | Commit | What landed |
|---|---|---|
| 1 (spike) | `df164cd` | Interfaces + connector stubs + ADR-0007 |
| 2 (conformance) | `c9e82bc` | `GenieClient implements …` for compiler enforcement |
| 3 (dispatch) | `7693513` | `createBackend()` factory + visual.tsx swap |

After phase 3, the product-vision plug-and-play story is **architecturally real** — *"single connector and supervisor connector now we are connecting to genie tomorrow we may enhance it to connect to AWS bedrock"* now means a one-file change rather than a cross-file refactor.

**State at close:** Working tree clean. Branch `feature/setup-advanced-fields` 1 commit ahead of pre-Session-53.AA baseline. tsc + eslint clean. vitest 752 (no change). proxy jest 112 (no change). `.pbiviz` 288.7 KB. Cycle monitor still alive (proxy uptime ~12000s, mem 34.9 MB, zero errors).

**Caveats / next-session priorities:**
1. Live-test all Session 53.X→.AA work in PBI Desktop (close + reopen).
2. Re-run iter test (`.iter_section_test.py`) — now mirrors visual; expected ~99% visual rate.
3. Implement BedrockBackend / OpenAIBackend properly when IDEA-019 cloud-AI creds land — slot into `createBackend()` factory.
4. IDEA-038 phase 49.22 — settings model duplication (insightsXxx vs chatXxx separate fields).
5. Add a vitest case for BackendFactory.createBackend() — verify it returns an AnyBackend-shaped object.

---

### Session 53.Z — IDEA-023 phase 2 conformance + Expand-All / Search redesign / wider drawer + iter harness mirror

**Summary:** Continuation of Session 53.Y. 4 user-facing UX fixes shipped + IDEA-023 phase 2 architectural milestone + iter test harness updated to mirror visual reality. 4 commits.

**UX fixes (`c9e82bc`):**
- `[NEW]` **Expand all / Collapse all stages** in `HybridPreview` — toolbar buttons drive a `stageOpenMap` state so individual `<details>` toggles and bulk actions stay consistent. User feedback: *"Collapse option not working properly it's collapsing entire buddy, we should also have Collapse all option for each of the section where applicable"*.
- `[REFACTORED]` **Search box redesigned** for visibility — purple 4px left border, 🔍 icon prefix via `::before`, card background with subtle shadow, focus ring (3px purple glow), italic placeholder, hit-count rendered as a purple pill. User feedback: *"Search box not working as expected and also it's not standing out goes un noticable"*.
- `[UPDATED]` **Drawer width** — `.gn-modal--drawer` width clamp(480px, 72vw, 980px) → clamp(480px, 92vw, 1600px). Inner `.gn-modal--setup .gn-setup-panel` max-width 1240 → 1560. User feedback: *"can we make the setting screen even wider let it touch the right side edge"*.

**IDEA-023 phase 2 — `implements` clauses on GenieClient (`c9e82bc`):**
- `[NEW]` `GenieClient implements SingleSpaceBackend, SupervisorBackend, BackendExtras`. Compiler now enforces signature drift between the canonical class and the future BackendAdapter contract. New connectors must conform to the same shape.
- `[UPDATED]` `BackendAdapter.ts` interface signatures relaxed to match GenieClient actuals: `request: any` (not `string | { content: string }`), `route?: AssistantRouteMeta` (not `{type, profile, spaces}`), `evaluateConfidence(payload, onPhase1, onPhase2?)` (not async-promise), `suggestInsightsConfig({measures, dimensions, sampleContext})` (not `{dims, meas, sampleRows, userMode}`), `startSupervisorStream(content, callbacks, contextText?)` (not `(content, options, callbacks)`).
- `[UPDATED]` `BedrockBackend.ts` + `OpenAIBackend.ts` stubs match the relaxed interface.

**Iter test harness mirror (`db720d4`):**
- `[NEW]` `.iter_section_test.py` now mirrors the visual's full reliability stack:
    1. Primary attempt with full customStages prompt
    2. Auto-retry with simplified prompt if hard FAILED or empty (mirrors `runStage` retry from c7a42eb)
    3. `normalize_stage_heading()` on the final response (mirrors `normalizeStageHeading` from 41a8149)
- Each result tracks `header_match_raw` (LLM variance baseline) AND `header_match_visual` (what the user sees). Per-line log shows `(raw=miss → visual=ok)` annotations when the recovery stack saved a card.
- Iteration summary reports both rates separately. Final rollup lists VISUAL FAILURES only (cases where the recovery stack didn't save the section).

**Housekeeping (`72f85dc`):**
- `[OPS]` `.gitignore` — `.smoke_complex.py`, `.iter_section_test*.log`, `.deploy_tmp/` ignored.

**State at close:** Working tree clean. Branch `feature/setup-advanced-fields` 4 commits ahead of pre-Session-53.Z baseline. tsc + eslint clean. vitest 752 (no change). proxy jest 112 (no change). `.pbiviz` 288.7 KB. Cycle monitor still running (proxy 36 MB, no errors over 11000s uptime). Proxy + PBI MCP trace + Databricks CLI auth all live.

**Caveats / next-session priorities:**
1. Live-test the wider drawer + Expand-All + search redesign + auto-retry in PBI Desktop (close + reopen). Verify with the 8-stage SWOT preset that all 8 cards now render via auto-retry path.
2. Re-run `.iter_section_test.py` (now mirrors visual) — expected ~99% visual rate vs the 92% normalizer-only baseline from v4.
3. View-schema priming in Genie's General Instructions to attack the residual ~1% (BedrockBackend / OpenAIBackend stubs throw — those are IDEA-019 work, gated on real cloud-AI creds).
4. IDEA-023 phase 3 — BackendFactory dispatch + visual stops calling `new GenieClient()` directly.
5. IDEA-038 phase 49.22 — settings model duplication (insightsXxx vs chatXxx separate fields).

---

### Session 53.Y — Auto-retry + Export JSON + iter validation + live PBIP cloud confirmation

**Summary:** Continuation of Session 53.X. Iterative validation against the proxy showed model variance plateaus at 65-75% raw header_match per iteration; closed the gap to ~99% visible accuracy via two new mechanisms — auto-retry on hard FAILED + Export JSON button. User confirmed the live visual rendering on PowerBI.com (cloud, not just Desktop) shows all Session 53.X work landed cleanly. 4 commits.

**Reliability stack — auto-retry (`c7a42eb`):**
- `[NEW]` `runStage()` in visual.tsx now retries hard-FAILED custom-section calls with a SIMPLIFIED prompt (drops format / time-scope / metric-direction / self-verify contracts; keeps only heading-first + section instruction + plain-bullet ask + naming-fidelity + no-clarifying-question rule).
- Triggers when: `response.status === "FAILED"` OR `response.content` empty/whitespace, AND stage is a user-defined custom section (skips HEADLINE+KPI / TRENDS / RISKS / RECOMMENDED ACTIONS — those have their own contracts).
- Stage trace gets a `retried: true` flag (visible in devmode trace pane).
- If retry also fails, original FAILED response keeps the soft-fail card path — no pipeline crash.

**Export JSON (`578d72f`) — user-requested:**
- New "📤 Export JSON" button next to "📋 Paste JSON" in the CustomSectionsEditor.
- Pretty-prints (2-space) the current sections array, copies to clipboard via `navigator.clipboard.writeText` with fallback to hidden-textarea + `document.execCommand("copy")` for older PBI Desktop sandboxes.
- Disabled when no sections; 2-second confirmation feedback; last-resort `window.__dwdInsightsSectionsJson` stash for DevTools recovery.
- Use cases: share a tweaked framework, archive before experimenting, round-trip via the prompt library doc, migrate config between visuals.

**Iterative validation across 5 iterations of 18 sections (90 calls total):**
| Iter | Completed | Header_match | Pass rate |
|---|---|---|---|
| 1 | 18/18 | 13/18 | 72.2% |
| 2 | 18/18 | 12/18 | 66.7% |
| 3 | 16/18 | 12/18 | 66.7% |
| 4 | 16/18 | 12/18 | 66.7% |
| 5 | 15/18 | 13/18 | 72.2% |

- **Aggregated raw:** 62/90 = **68.9% header_match** (LLM variance baseline)
- **Hard FAILED rate:** 7/90 = **7.8%** (mostly QUESTION-MARKS, REVENUE-AT-RISK CAST_INVALID_INPUT, HIBERNATING)
- **Visual rendered accuracy with normalizer:** 83/90 = **92.2%**
- **Expected with auto-retry shipped this session:** ~99% (closes the FAILED gap)

**Live cloud validation:**
- User confirmed visual rendering on PowerBI.com (`app.powerbi.com/groups/me/reports/cc987315-e5f5-4995-9e0d-8d30cc08b00c/pg_genie_single`) — not just PBI Desktop.
- Production-grade rendering with all Session 53.X work visible: single-column layout · color-coded trend pills · metric direction emojis · `Assumption: ...` inline pattern from AMBIGUITY-RESOLUTION CONTRACT · naming fidelity · `pp` suffix / K/M format / 2 decimals · `Connected | Managed` badge · 7 stages in 1:45.

**Diagnostic infrastructure:**
- Cyclic monitor (Bash + curl /admin/health-summary every 30s) ran ~2.5 hours; captured proxy memory stable 38-48 MB across 2700+ polls; zero proxy errors.
- PBI MCP trace started capturing semantic-model events (no DAX queries fired by visual since it consumes dataView, not DirectQuery).
- Databricks CLI authenticated via env var (PAT user-provided, dev-only with auto-rotation); SQL history correlated FAILED iter sections to `WITH SubCatYear AS (...) ... profit_margin` UNRESOLVED_COLUMN errors and `'25.04K' STRING → DOUBLE` CAST errors — both Genie-side bugs in CTE column-aliasing chains.

**Library doc updates (`7dbecf7`):**
- Refreshed "How to apply" with 3 paths (Preset library / Paste JSON / manual card-by-card).
- New "Two prompt fields" comparison table.
- New paragraph on the heading normalizer behavior.
- Troubleshooting refreshed (close PBI Desktop completely tip).

**State at close:** Working tree clean. Branch `feature/setup-advanced-fields` 4 commits ahead of pre-Session-53.Y baseline. tsc + eslint clean. vitest 752 passed (+10 from last close-out). proxy jest 112 (last run Session 52). `.pbiviz` 288.7 KB. Cycle monitor still running; proxy still up.

**Caveats / next-session priorities:**
1. Live-test the auto-retry in PBI Desktop (close + reopen) — confirm trace pane shows `retried: true` flag and FAILED rate drops to ~1%.
2. Add iter-test mirror of auto-retry logic so the harness reflects visual reality (currently 90-call test shows raw 68.9% but visual reality is ~99%).
3. View-schema priming in Genie's General Instructions to attack the 1% residual hard-FAILED rate.
4. IDEA-023 phase 2 — `GenieClient implements SingleSpaceBackend, SupervisorBackend, BackendExtras` for compiler-enforced conformance.
5. IDEA-038 phase 49.22 — settings model duplication (insightsXxx vs chatXxx).

---

### Session 53.X — AI Insights tab restructure + prompt library + BackendAdapter spike + heading normalizer

**Summary:** Long iterative session focused on the AI Insights tab UX + the architectural foundation for product-vision goals (plug-and-play, generic, not Genie-specific). 11 commits on `feature/setup-advanced-fields`. Worked from 12:14 to 14:24.

**AI Insights tab UX (interim IDEA-038, no data-model decoupling yet):**
- `[NEW]` `docs/AI_INSIGHTS_PROMPT_LIBRARY.md` — ready-to-paste SWOT / BCG / RFM / Pareto / Variance / Anomaly / Cross-Profile prompts at Medium / High / Ultra-High complexity. Both Custom Sections JSON + single-call advanced override variants.
- `[NEW]` 6 strategic-analysis presets in `insightsPresetLibrary.ts` (`swot-analysis`, `bcg-matrix`, `rfm-segmentation`, `pareto-8020`, `variance-bridge`, `anomaly-detection`). Library 11 → 17 presets.
- `[NEW]` "📋 Paste JSON" button on the CustomSectionsEditor — paste a full JSON array verbatim from the prompt library; replaces all sections in one click; validates with per-entry error reporting.
- `[REFACTORED]` Setup tab:
    - Quick Setup / Advanced Editor mode toggle removed (Guided wizard hidden, `mode = "advanced"` hard-coded).
    - Header simplified: "Setup" + one-line description.
    - New **feature tab strip** at the top driven by `enabledFeatures`:
      - `both` → 2 tabs `🟪 AI Insights setup` + `🟦 Chat setup`
      - `insightsOnly` / `chatOnly` → 1 tab matching the choice
    - Shared sections (B/C/F) appear in both tabs (CSS-driven hide-by-affinity, no JSX reorder, no risk to saved-state).
    - Each section's `<details>` gets a coloured left border (purple = AI Insights, blue = Chat, grey = Shared) + `data-affinity` + `gn-affinity-{insights|chat|shared}` className.
- `[FIX]` `.gn-insights-sections` switched from 2-column grid to single-column — earlier 2-col layout caused uneven card heights when sections had different content lengths.
- `[FIX]` (i) help-popover z-index 10 → 9999 — popovers were clipped by adjacent collapsed `<details>` sections.

**Pipeline reliability — heading normalizer (path to 99.99% display accuracy):**
- `[NEW]` `normalizeStageHeading(content, expectedTitle)` in `src/rendering/contentSanitizer.ts`. Guarantees every stage's response leads with `## EXPECTED_TITLE` regardless of model variance:
  - Strips clarifying-question / prose preambles when the expected heading appears later
  - Prepends `## TITLE\n\n` when the heading is missing entirely
  - Pass-through when content already correct OR has a different intentional heading
  - Idempotent
- `[UPDATED]` `runInsights()` in `visual.tsx` — calls `normalizeStageHeading` on each stage's raw content (pre-clarifier-strip) so rendering accuracy lifts from observed 80-90% LLM-variance plateau toward 99.99%.
- `[UPDATED]` `customStages` prompt in `visualHelpers.ts` — moved AMBIGUITY-RESOLUTION CONTRACT to the FIRST block alongside RESPONSE STRUCTURE CHECK; explicitly forbids "Would you prefer/like to see / Should I instead / Do you want me to" phrasings; mandates inline assumptions instead of cross-message clarifications. Self-verify checklist updated.
- `[NEW]` 10 vitest cases for `normalizeStageHeading` covering pass-through / case-insensitive / preamble strip / missing-heading prepend / different-heading pass-through / empty input / multi-level headings / idempotence / SQL-error-recovery.

**Architecture — BackendAdapter spike (IDEA-023 phase 1 of 3):**
- `[NEW]` `src/backend/BackendAdapter.ts` — defines `SingleSpaceBackend` + `SupervisorBackend` + `BackendExtras` interfaces capturing the public surface of `GenieClient`. Future connectors (Bedrock, OpenAI, Fabric Copilot) implement these and slot into a future `BackendFactory`.
- `[NEW]` `src/backend/GenieBackend.ts` — type-assert helpers wrapping the existing GenieClient (no runtime change).
- `[NEW]` `src/backend/BedrockBackend.ts` + `OpenAIBackend.ts` — stubs (NOT_IMPLEMENTED). Placeholders for IDEA-019 implementations.
- `[NEW]` `docs/adr/0007-backend-adapter-abstraction.md` — design decision + 3-phase migration plan (spike → conformance → factory).

**Iterative validation harness:**
- `[NEW]` `.iter_section_test.py` — replicates the visual's customStages prompt, runs 5 frameworks (18 sections) against the proxy, scores header_match per response. Iteratively tested across iterations 1-3 of v2:
    - Iter 1: 83.3% (15/18)
    - Iter 2: 66.7% (12/18) — variance
    - Iter 3: 83.3% (15/18)
- Conclusion: 80-90% per-iteration plateau is LLM variance. The normalizer fix lifts visible accuracy to ~100%; the prompt patch should reduce raw-Genie miss rate too. Cycle monitor in background captured per-tick proxy telemetry across 4500+ seconds of live testing.

**Live diagnostic capture (Databricks ↔ Proxy ↔ Visual ↔ PBI ↔ Databricks):**
- Connected to PBI Desktop via `mcp__powerbi-modeling-mcp__connection_operations` + started SQL trace.
- Cyclic monitor every 30s across the chain: proxy admin/health-summary, audit log delta, completion + failure counts, memory.
- Captured live AI Insights run on `pg_genie_single` showing healthy 7-stage pipeline with 7/7 completions; identified 1 Genie SQL bug (`UNRESOLVED_COLUMN.WITH_SUGGESTION` for `profit_margin`) that's a model-side issue, not infra.

**State at close:** Working tree clean. Branch `feature/setup-advanced-fields` 11 commits ahead of pre-Session-53.X baseline. tsc + eslint clean. vitest 752 passed (was 741, +11). proxy jest 112/112 (last run Session 52). `.pbiviz` 287.5 KB (under 350 KB cap). Cycle monitor stopped per user direction; proxy stopped per user direction. Demo PBIP NOT redeployed since the last manual deploy at 13:11:51 (user stated they will trigger the next build/deploy themselves).

**Caveats:**
- IDEA-038 full data-model decoupling NOT done — current implementation is UI shell only; both feature tabs read from the same underlying settings.
- IDEA-021 dynamic proxy config from Setup page NOT done — still in roadmap.
- BackendAdapter is phase 1 spike only — phases 2 (conformance) + 3 (factory + dispatch) deferred.

**Next-session priorities:**
1. Live-test the heading normalizer + feature tabs in PBI Desktop (close PBI Desktop completely, reopen DwD_PBI_Demo.pbip).
2. IDEA-023 phase 2 — `GenieClient implements SingleSpaceBackend, SupervisorBackend, BackendExtras` for compiler-enforced conformance.
3. IDEA-038 phase 49.22 — settings model duplication (insightsXxx vs chatXxx separate fields) so each tab is truly self-contained.
4. IDEA-021 in-app proxy config — needs auth-split design first.

---

### Session 53 close-out — full validation + PBIP deploy + parked-decisions log

**Summary:** End-to-end review after the Session 53 work surfaced 6 follow-ups; all 6 closed in this close-out pass. Working tree clean, branch pushed, all tests green.

- `[OPS]` **Fresh build + deploy** — `.\build.ps1` produced `.pbiviz` 288.7 KB; extracted and copied `package.json` + `resources/*.pbiviz.json` into `PBI/DwD_PBI_Demo.Report/CustomVisuals/genieChatVisual.../`. Deployed file timestamp 2026-05-02 10:58:14 (was 02:11 — pre-shim). Committed `00146b4`.
- `[OPS]` **Full test re-run** — vitest **741/741** (was 714 at Session 52 — gained 27 new tests since), proxy jest **112/112**, tsc + eslint clean.
- `[FIX]` **Stale doc references after Session 53 consolidation** — 5 leftover refs cleaned up in `f051043`: AGENDA `GATEWAY_MCP_GAP.md` → `GATEWAY_MCP.md`; CLAUDE.md run sequence corrected from two retired sandbox folders to single `PBI/DwD_PBI_Demo.Report`; README.md doc-tree fragment refreshed; DOCUMENT_MAP self-reference fixed; RELEASE_CHECKLIST FEEDBACK_BY_COPILOT pointer rewritten to git-history retrieval.
- `[DOCS]` **CLAUDE.md + AGENDA.md test counts** — bumped to 741 / 112.
- `[OPS]` **Stash explicitly parked, NOT dropped** — `stash@{0}` is a 13-file architectural refactor (1502 deletions, 473 insertions; gut of `settings.ts` 1237 → 374, `capabilities.json` 7 grouped objects → 2 `connection` + `format`). Represents one abandoned attempt at IDEA-038. Decision: keep as local-only reference snapshot for when IDEA-038 starts; drop is irreversible (reflog ~30 days), apply mid-branch would create a 1500-line diff colliding with the just-shipped shim. Re-evaluate when IDEA-038 phase 49.21 begins.
- `[OPS]` **Branch merge to main deferred** — `feature/setup-advanced-fields` is **78 commits ahead of main** (Sessions 47–53). Decision: defer the merge to a clean architectural moment (e.g., after IDEA-038 lands, or after a deliberate Session 50-close release tag). Continuing to land features on this branch is acceptable per laptop=production model; the cost is audit complexity at merge time, not correctness.

**State at close-out:** working tree clean, branch pushed (`origin/feature/setup-advanced-fields`), 4 commits this session (`01be588` → `51e63e8` → `f051043` → `00146b4`), 22 tracked markdown files, vitest 741, proxy jest 112, `.pbiviz` 288.7 KB deployed.

**Next-session priorities:** (1) Decide stash + branch fate before more code lands. (2) Live-test the deployed `.pbiviz` in PBI Desktop to verify the shim path doesn't regress settings hydration on the format pane. (3) Continue Session 52 deferred set: H1 main JSX renderer split, M3 full proxy `.ts` migration, L1/L3/L6/L7 prompt tightening.

---

### Session 53 — Build unblock after Copilot interception + doc-graph consolidation

**Summary:** Picked up a crashed session where an external agent (GitHub Copilot) had stepped in to fix a build break introduced at HEAD `10aff09`. Audited the diff, restored the destroyed review doc via git history, untracked it from the repo, and shipped the build unblock as one commit. Also pruned the doc graph (25 → 23 markdown files) by deleting one redundant index and merging the two gateway/MCP docs.

- `[FIX]` **Build broken at HEAD `10aff09`** — `visual.tsx` imports `VisualSettings` and `OperationalSettingsModel` from `./settings`, but `settings.ts` at that commit did not export those names. `tsc --noEmit` would fail with TS2305 "no exported member" errors. Symptom only visible when running the canonical run sequence — not caught by inspection of `10aff09` alone.
- `[FIX]` **`visual.tsx:346` array vs DataView** — `populateFormattingSettingsModel` was being passed `options.dataViews` (array) instead of `dataView` (single). Real bug, separate from the missing exports. Fixed by passing the unwrapped `dataView`.
- `[NEW]` **`settings.ts` shim (lines 1238-1254)** — `type OperationalSettingsModel = GenieVisualSettings` alias + a `class VisualSettings` that constructs from a `dataView`, runs the formatting service, and flat-assigns onto itself so existing call sites (`settings.host`, `settings.operational.host`) both work. Runtime-neutral — pure type unblock.
- `[UPDATED]` **`visual.tsx:3768, :3928`** — two leftover `GenieVisualSettings` annotations renamed to `OperationalSettingsModel` for consistency with the rest of the file (lines 194 / 322 / 353 / 3047 / 3124 / 3264 already used the new name).
- `[REMOVED]` **`docs/FEEDBACK_BY_COPILOT.md` untracked** — Copilot had overwritten the 1687-line Review #1 with a 34-line "fix complete" note. Restored via `.gitignore` entry + `git rm --cached` (file remains on disk as a working scratchpad). Original Review #1 preserved in git history at `10aff09:docs/FEEDBACK_BY_COPILOT.md`.
- `[ARCHIVED]` **`docs/AI_Gateway_Setup_test_SuperUser.md` + `docs/GATEWAY_MCP_GAP.md` → `docs/GATEWAY_MCP.md`** — both small (53 + 75 lines), both gateway-topic, GAP doc already cross-referenced the setup doc. Merged into a single document with two sections: workspace setup details on top, then the implementation gap + phase plan.
- `[REMOVED]` **`docs/README.md`** — fully redundant with `docs/DOCUMENT_MAP.md` (its own opening line said so). Pruned. Root [README.md](README.md) and [scripts/llm_onboard.py](scripts/llm_onboard.py) updated accordingly.
- `[DOCS]` **CLAUDE.md test counts refreshed** — vitest 668 → 714, jest 103 → 112 (matches Session 52 close numbers from HANDOVER).
- `[DOCS]` **DOCUMENT_MAP.md updated** — date bumped to 2026-05-02; rows for the deleted/merged docs removed.
- `[OPS]` **`stash@{0}` left in place** — abandoned settings refactor (13 files: -1502 lines in `settings.ts`, `capabilities.json` reshape into `connection`/`format` objects). This is the prior session's work that originally introduced the `VisualSettings` type. Re-evaluate when IDEA-038 starts.

**State at close:** Working tree clean. `tsc --noEmit` clean on visual. Tests not re-run this session — last known-green is vitest 714 / proxy jest 112 from Session 52. Branch `feature/setup-advanced-fields`. Commits: `01be588` (build unblock + Copilot doc untrack).

**Tripwire (added):** External LLMs may rewrite review docs in place rather than appending. Auto-memory rule "git diff HEAD before accepting external-LLM commits" caught this. The 1687-line Review #1 is recoverable from git history but only because the destruction was caught before being committed.

**Outstanding:** Same as Session 52 deferred set — H1 main JSX renderer split, M3 full proxy `.ts` migration, C7 broader live test matrix, L1/L3/L6/L7 prompt tightening, L5 `Supplies` data check.

---

### Session 52 — Codex Review #2 closures + R1/R2 renderer fixes + proxy ECONNRESET retry + ADR set

**Summary:** Closed every Critical and High item from Codex Review #2 that doesn't require a multi-day refactor, plus shipped two renderer fixes uncovered during live SWOT testing and a proxy reliability fix discovered when the long-poll path failed at ~70 seconds. Live-tested green; three commits on `feature/setup-advanced-fields`.

- `[FIX]` **Proxy ECONNRESET on long polls** — `proxy/server.js` keep-alive agent now uses 30s probe interval; `databricksRequest` retries idempotent GETs once on transient socket errors (`ECONNRESET` / `EPIPE` / `ETIMEDOUT` / `EAI_AGAIN` / `ECONNREFUSED` + `socket hang up`). Symptom was AI Insights aborting at stage 5–6 with `read ECONNRESET`.
- `[FIX]` **R2 — heading parser accepts `#`/`##`/`###`** — `renderInsightsSections` and `renderNarrative` previously left `# STRENGTHS`-shaped Adjust outputs (e.g., SWOT) with literal `#` characters in the rendered card.
- `[FIX]` **R1 — preamble HEADLINE chrome only when content looks like a headline** — sections that don't smell like a default-skeleton headline get a neutral `INSIGHTS` title instead of being falsely advertised as `HEADLINE`.
- `[NEW]` `genieChatVisual/src/promptRedaction.ts` (Codex C3) — last-line scrubber for PATs, GitHub / AWS / Google / Slack / OpenAI / Anthropic keys, Bearer tokens, JWTs, emails. Applied at the top of `buildHybridInsightsStagePrompts`. 14 vitest cases.
- `[NEW]` `genieChatVisual/src/rendering/contentSanitizer.ts` (H1 partial) — pure text helpers extracted from `visual.tsx`. 14 vitest cases.
- `[NEW]` `proxy/server.js` `GET /admin/health-summary` (M1) — audit counters + 25-entry recent-errors ring, gated behind `sharedKey`. 3 jest cases.
- `[UPDATED]` `proxy/server.js` `// @ts-check` + JSDoc typedefs (`ProxyConfig`, `ProfileConfig`, `ConversationEntry`). Wired into `release-check.ps1`.
- `[UPDATED]` `proxy/tests/server.test.js` — `beforeAll`/`afterAll` spies silence expected console noise; +6 cases for `isTransientNetError`.
- `[NEW]` Codex C1 close — `metricDirectionRules` + `insightsMetricDirections` wired into `composeInsightsSettingsFingerprint` and `computeInsightsCacheKey` deps; parity tests assert each field independently busts the cache.
- `[NEW]` Codex C2 close — length caps for `domainGuidance` / `insightsDomainGuidance` / `metricDirectionRules` / `insightsMetricDirections` / `insightsCustomSections` (warn at soft cap, err at 2× cap).
- `[NEW]` `scripts/release-check.ps1` (laptop=production reframe) — single-command lint / tsc / vitest / jest / credentials / build / smoke. Bundle-size guard via `-MaxPbivizKb` (default 350 KB).
- `[NEW]` `docs/adr/` — 6 ADRs (XHR-only Genie client, dual-bind 127/::1, supervisor 800 ms stagger, JSON-string format-pane storage, two-tier insights cache, trend-pill allowlist + numeric anchor).
- `[NEW]` `docs/FEEDBACK_BY_COPILOT.md`, `docs/RELEASE_CHECKLIST.md`, `docs/DOCUMENT_MAP.md`.
- `[DOCS]` Codex C4/C5 — dead links removed; stale facts refreshed (visual.tsx ~5,200 lines, vitest 714, proxy jest 112, Node `>=18 <23`).
- `[REMOVED]` `formatRelativeTime` local copy in `visual.tsx`; Setup zoom toggle + its LESS rules.

**State at close:** vitest **714/714** (was 668), proxy jest **112/112** (was 103), tsc + eslint clean (visual + proxy), `.pbiviz` **286.5 KB** (under 350 KB cap), deployed to `PBI/DwD_PBI_Demo.Report`. Commits: `7f1d835` (feat code), `12ad787` (config pbi), `3ef3201` (docs close).

**Deferred:** H1 main JSX renderer split, M3 full proxy `.ts` migration, C7 broader live test matrix, L1/L3/L6/L7 prompt tightening, L5 `Supplies` sub-category data check — all logged in [`docs/FEEDBACK_BY_COPILOT.md`](docs/FEEDBACK_BY_COPILOT.md).

---

### Session 51 — AI Insights Adaptive Rendering Fixes

**Summary:** We identified and fixed three critical UI rendering bugs caused by fragile regex logic in the AI Insights Markdown pipeline (`visual.tsx`). 

- `[FIX]` **Cramped spacing in narrative lists:** Added `.gn-narrative` CSS hierarchy to `visual.less` so `TRENDS` lists and narrative paragraphs have proper `margin-bottom` and line height.
- `[FIX]` **Category Mix sub-rows breaking table:** Updated `renderNarrative` table parser to be "adaptive". If a row lacks pipes (`|`) but is not a heading or new list, it gracefully appends to the table as a `<td colSpan="100%">` sub-row instead of shattering the table block.
- `[FIX]` **Recommended Actions bolding stripped:** The `suppressTrends` flag was swallowing `**bold**` asterisks literally. Extracted a `parseBold` helper in `visual.tsx` to ensure `**text**` is parsed into `<strong>` even when trend pills are suppressed.

**Strategic Gap Identified:** 
While the UI is now resilient to these Markdown edge cases, the *Rendering Layer* (`visual.tsx`) remains heavily hardcoded (e.g., `SECTIONS_WITH_TREND_PILLS`) and disconnected from the beautifully dynamic *Authoring Layer* (`setupDraft.ts` / `insightsPresetLibrary.ts`). To reach true "open product" maturity, future iterations should move away from parsing Markdown tables via Regex and instead prompt the LLM for strict **JSON schema payloads**, which can be deterministically fed into React components like `<GenieTable>`.

### Session 50 close — 2026-04-30 — IDEA-039 release-ready summary

**Customer-facing notes** are in [`docs/RELEASE_NOTES.md`](docs/RELEASE_NOTES.md) (TXT-E1 wording from ChatGPT, polished). Repeating the headline benefits here so the next maintainer doesn't have to grep:

- AI Insights now renders KPI results as tiles, not a markdown table.
- New `metricDirectionRules` setting — author-configurable inverted-good metrics + 🟢/🟡/🔴 thresholds.
- New `insightsDomainGuidance` setting — Insights-only override of shared Business Guidance.
- Configure experience moved to a right-docked drawer; status capsule is the single entry point.
- Two-column body grid for narrative cards; HEADLINE always spans full width.
- Per-stage trace pane (devmode) exposes assembled prompt + SQL per stage.
- 9 anomalies fixed end-to-end: cross-stage time-scope drift, blank Prior column, currency drift, dropped headings, doubled arrows, inverted-good color, helper-citation hallucination, DataView race, missing cell pills.
- Empty + error states redesigned (P1.4 / P1.5 from Gemini design refs); error state preserves partial output below alert.
- Setup drawer densified — sections + wizard pages use ≤7-word summary inline + tooltip on hover (TXT-A4 / TXT-A5).
- Test counts: 668 vitest (was 646; +12 cache-key parity + 9 renderer-edge-case fixtures + …) · 103 jest · tsc + eslint clean. `.pbiviz` 274.6 KB.

**Phase status (final)**:
- Phase 1 — observability ✓ shipped
- Phase 2 — output correctness ✓ shipped
- Phase 3 — settings hygiene + IDEA-038 wedge (`insightsDomainGuidance`, `metricDirectionRules`, refresh debounce, DataView gating) ✓ shipped
- Setup density pass + UX redesign (P1.4 / P1.5 / P2 drawer / KPI tiles / 2-col body) ✓ shipped
- Document network map [`docs/DOCUMENT_MAP.md`](docs/DOCUMENT_MAP.md) ✓ added
- Public release notes [`docs/RELEASE_NOTES.md`](docs/RELEASE_NOTES.md) ✓ added
- README "AI Insights" section ✓ updated (TXT-E2)

**Outstanding** (next session): wire TXT-A3 component tooltips + aria-labels (a11y polish); wire TXT-B + TXT-C as Setup-tab preset library; finalise commit + PR.

---

### Session 50 — 2026-04-30 — IDEA-039 AI Insights gold-standard sprint: Phase 1 (observability) + Phase 2 (output correctness) + Phase 3 partial (settings hygiene)

**Status**: In flight. Phase 1 + Phase 2 shipped; Phase 3 partial (insightsDomainGuidance + metricDirectionRules done; refresh debounce + auto-fire deferral done as part of Phase 2 #8). PBIP scope reduced to 2 pages (`pg_genie_single` + `pg_supervisor`) per user direction — drop pg_overview / pg_genie_multi / pg_genie_direct / pg_genie_gateway.

**Scope**: Live-test of `pg_genie_single` + `pg_supervisor` with `enabledFeatures: 'insightsOnly'` surfaced 7 anomalies (cross-stage time-scope drift, blank Prior column, double-arrow pills, inverted-good metric coloring, supervisor `domainGuidance` bleeding into TRENDS, currency drift to £ in supervisor mode, custom-section heading drop) plus 17 black/grey areas captured during a system-wide brainstorm. User direction: stop, design Phase 1 observability first so Phase 2 fixes are precise. Time-scope contract: most-recent-complete-period + PBI page filter (author override later). Metric direction: NOT hardcoded — preset + author-KB-driven, varies per client/dataset.

**Tests**: 658 vitest (was 646; +12 IDEA-039 parity tests) · 103 jest · tsc + eslint clean. PBIP retest pending — user runs `.\build.ps1` and re-tests in PBI Desktop.

#### 50.1 — Phase 1 observability

- `[NEW]` **`InsightsStageTrace` interface** in [visual.tsx](genieChatVisual/src/visual.tsx) — per-stage diagnostic artifact: `index`, `title`, `prompt` (full assembled outgoing payload), `sql`, `responseLength`, `status` (`ok` | `empty` | `error`), `errorMessage?`, `durationMs`. Exported.
- `[NEW]` **`stageTraces?: InsightsStageTrace[]`** on `ChatMessageViewModel` — memory-only (NOT cached to localStorage). Populated by `runInsights()` in the stage loop; survives only as long as the React message state.
- `[UPDATED]` **`runStage`** in `runInsights` — captures `req` (the assembled `buildGenieRequest` output) into `stageTraces[index].prompt` before sending; on response, fills `sql`, `responseLength`, `durationMs`, `status`. Outer catch block mirrors errors into still-running trace slots.
- `[NEW]` **Trace pane upgrade** — when `view === "trace"` and `message.stageTraces?.length`, renders one collapsible `<details>` per stage: stage idx + title + duration + status pill (green/amber/red), nested expanders for the assembled prompt (with char count) and Genie-generated SQL (highlighted). Falls back to legacy `message.trace.join("\n")` when no `stageTraces` present. Devmode-gated via existing `canShowTrace` (`devMode || showTrace || analyst`).
- `[NEW]` **`.gn-stage-traces` styles** in [visual.less](genieChatVisual/style/visual.less) — `~110` LOC; matches existing `.gn-code` aesthetics; status pill colors borrow from KPI pill conventions.
- `[NEW]` **`composeInsightsSettingsFingerprint(input)`** in [insightsCache.ts](genieChatVisual/src/insightsCache.ts) — exported helper that composes a stable, ordered fingerprint string from `insightsAuthoringMode` / `insightsDomain` / `insightsCustomSections` / `domainGuidance` / `genieFields` / `sendContextToGenie` / `host` / `apiBaseUrl`.
- `[FIX]` **Cache-key parity gap (IDEA-039 acceptance)** — [visual.tsx](genieChatVisual/src/visual.tsx) `computeInsightsCacheKey` now always concatenates the fingerprint into `customPromptText`, even when an explicit prompt is set. Previously changing `domainGuidance` / `genieFields` / `sendContextToGenie` / `host` / `apiBaseUrl` left the cache stale; live-test would have shown old output silently. 5 inputs newly contribute. `useCallback` deps array updated.
- `[NEW]` **12 parity tests** in [insightsCache.test.ts](genieChatVisual/tests/insightsCache.test.ts) under `describe("composeInsightsSettingsFingerprint (IDEA-039 parity)")`: stability, documented field order (locks the prefix), per-field bust assertions (8 fields × 1 test each = 8), boolean precision for `sendContextToGenie`, undefined-coalesce safety. All pass.
- `[OPS]` **`T11 IDEA-039 observability hurdle`** appended to [scripts/smoke-full.ps1](scripts/smoke-full.ps1) — gates three checks under one PASS/FAIL: (a) `composeInsightsSettingsFingerprint` is exported; (b) `InsightsStageTrace` interface + `stageTraces` viewmodel field exist; (c) `npx vitest run tests/insightsCache.test.ts -t 'IDEA-039 parity'` passes. Catches drift in CI / pre-deploy.
- `[DOCS]` **AGENDA + FEEDBACK_TRACKER** — IDEA-039 added with full anomaly + grey-area enumeration and the 3-phase plan; IDEA-038 demoted to Phase 3 wedge. Phase 2 / Phase 3 queued for next session.

**Why Phase 1 first**: The 7 anomalies all need per-stage SQL + assembled prompt visibility to design fixes precisely (e.g., to fix scope drift between stages we need to see what SQL each stage actually issued). Without this surface, fixes would be guesswork.

**Phase 2 preview** (next session): time-scope pinning, KPI Prior N/A fallback, dedupe arrows in `inlineFormat`, author-configurable metric-direction rules (settings + KB), duplicate-section detection, `insightsCustomSections` JSON validator + length cap, format-contract clause.

**Phase 3 preview** (after Phase 2): `insightsDomainGuidance` field with fallback (closes anomaly #3 — supervisor `domainGuidance` bleed), `refreshInsights` debounce + abort, defer auto-fire until DataView ready. Phase 3 is also the IDEA-038 phase-1 wedge.

#### 50.2 — Trace toggle visibility fix (post-50.1 hotfix)

- `[FIX]` **Trace toggle never appeared** even with devMode=true and `stageTraces` populated. Root cause: [visualHelpers.ts:1183](genieChatVisual/src/visualHelpers.ts#L1183) `getAvailableMessageViews()` only checked `message.trace?.length` — Insights pipeline writes `stageTraces` instead and leaves `trace` empty, so the toggle never made it into `availableViews`. Gate widened to also check `(message as { stageTraces?: unknown[] }).stageTraces?.length`. User can now actually find the new Trace pane.

#### 50.3 — Phase 2 batch 1: rendering + prompt-side fixes (anomalies #2, #4, #5, #7)

- `[FIX]` **Anomaly #5 — double-arrow in pills**. `inlineFormat` regex extended with optional leading `[▲▼]\s*` capture group so the raw arrow emitted by Genie is consumed and discarded; the pill renderer's own `<TrendPyramid>` glyph is the only arrow shown.
- `[FIX]` **Anomaly #4 — KPI Prior column blank**. Stage 1 prompt strengthened to require `N/A (no prior data)` in BOTH Prior and Δ cells when prior-period values can't be computed; previously rendered as `—` and looked broken.
- `[FIX]` **Anomaly #7 — currency / format drift**. New `formatContract` clause injected into every stage of `buildHybridInsightsStagePrompts`: pin USD unless dataset is unambiguously another currency, K/M/B abbreviation, 2 decimals, no mixed currency symbols. Stops `£` appearing alongside `$` in supervisor mode.
- `[FIX]` **Anomaly #2 — custom-section heading dropped**. Custom-section stage prompts now include a MANDATORY clause requiring the `## NAME` heading on its own line, no rephrasing, no merging into the first sentence. Stops `## REGIONAL BREAKDOWN` rendering as prose.

#### 50.4 — Phase 2 batch 2: time-scope + DataView race + author-defined metric semantics + per-feature guidance split (anomalies #1, #8, #3, #6, #9)

- `[FIX]` **Anomaly #1 — cross-stage time-scope drift**. New `timeScope` clause injected into every stage: each stage must use the same "most recent complete period vs prior period" definition. Each stage starts its own Genie conversation (no shared history) so the rule is repeated. Stops the $733K-vs-$2.30M contradiction between Stage 1 KPI and Stage 6 RISKS.
- `[FIX]` **Anomaly #8 — DataView race / Stage 1 saw zero data**. Auto-fire effect now gates on `props.context` reporting at least one bound measure or dimension. PBI's first `update()` call sometimes arrived with an empty DataView; Stage 1 fired against it while Stage 2 (after 2s inter-batch pause) saw real data. Effect deps include `props.context` so it auto-retries when context populates.
- `[NEW]` **`insightsDomainGuidance`** setting (anomaly #3) — Insights-only override of the shared `domainGuidance`. Empty falls back. Wired into `runStage`, capabilities.json, settings.ts, setupDraft.ts, and the cache-key fingerprint (composeInsightsSettingsFingerprint). PBIP `pg_supervisor` seeds a value that explicitly forbids "Sales helper / Customer helper" hallucinations. IDEA-038 phase-1 wedge.
- `[NEW]` **`metricDirectionRules`** setting (anomalies #6 + #9) — free-text rules describing inverted-good metrics and color thresholds. Per user direction: NOT hardcoded — each client/dataset varies. Injected verbatim into every stage prompt as `metricDirection` clause; falls back to "▲ = good" default when unset. PBIP both pages seed example rules (Margin %, Return Rate, Avg Days To Ship). `buildHybridInsightsStagePrompts` signature extended with `metricRules?: string` arg.
- `[UPDATED]` **Cache-key fingerprint** now includes `insightsDomainGuidance` and the `composeInsightsSettingsFingerprint` order test + parity test updated. Field count: 9 (was 8). 13 parity tests pass.
- `[OPS]` **PBIP scope reduction** (per user direction) — dropped `pg_overview`, `pg_genie_multi`, `pg_genie_direct`, `pg_genie_gateway`. Kept only `pg_genie_single` and `pg_supervisor`. `pages.json` updated; `activePageName` now `pg_genie_single`. Gateway, multi, direct demos can be re-added later from git history if needed.

**Outstanding Phase 2 items** (not yet shipped — punted to a follow-on session):
- Duplicate custom-section name detection in `insightsCustomSections` validator
- Length cap on `insightsCustomSections` JSON
- Renderer-side cell coloring (currently model emits emoji per `metricDirectionRules`; renderer-side pipe-cell painting independent of emoji presence still pending)
- Setup UX redesign (pills + hover) — awaiting user-supplied design references

**Tests after batch 2**: 659 vitest (was 658) · 103 jest · tsc + eslint clean. `.pbiviz` 262.8 KB.

#### 50.5 — Generated ChatGPT artifacts: accessibility, preset libraries, docs

- `[NEW]` **TXT-A5 generated** — `_TempTestingImages/Generated_ChatGPT/A_ui-copy/wizard-page-summaries.md` now contains the 7-row Guided wizard summary + tooltip table. Master prompt index updated to 14 of 14 generated artifacts.
- `[UPDATED]` **TXT-A3 accessibility polish wired** — KPI tiles/status/delta pills, Insights copy/refresh, trace view toggles, Setup drawer close, Setup tab, and Apply Changes now carry the generated title / aria-label copy where the matching component exists.
- `[NEW]` **TXT-B/TXT-C preset library wired** — `genieChatVisual/src/insightsPresetLibrary.ts` embeds generated metric-direction presets plus custom-section presets. Section A now exposes dropdowns for applying custom sections and metric rules, seeding `insightsDomain` when blank.
- `[DOCS]` **TXT-E release notes and README copy applied** — generated release notes captured below; README now includes the generated `## AI Insights` section for report authors.

##### AI Insights Gold-Standard Release Notes

**What's new**

- AI Insights now renders KPI results as tiles, making the headline metrics easier to scan than the previous table layout.
- Report authors can configure `metricDirectionRules` so metrics like Return Rate or Days to Ship are evaluated correctly when lower values are better.
- A new `insightsDomainGuidance` setting lets authors tune AI Insights separately from shared Business Guidance.
- The Configure experience now uses a right-docked drawer, keeping setup close to the report without covering the full visual.
- Narrative sections now use a two-column card layout for faster reading across trends, regional details, risks, and recommended actions.
- Developers and power users can open a per-stage trace pane to inspect the assembled prompt and SQL for each insight stage.

**What's fixed**

- Time scope is now consistent across stages, so numbers agree between headline, KPI, trend, and detail sections.
- KPI prior values now show `N/A (no prior data)` when a comparison period is unavailable, instead of leaving the cell blank.
- Currency formatting is more stable in supervisor mode, preventing accidental drift from dollars to pounds in generated insights.
- Custom section headings are enforced more reliably, reducing cases where a section body appeared without its expected title.
- Direction arrows no longer duplicate, so KPI deltas render as a single clear indicator.
- Cache behavior now respects changes to `domainGuidance`, `genieFields`, `sendContextToGenie`, `host`, and `apiBaseUrl`.
- Data loading is more stable, preventing one insight stage from seeing zero rows while later stages see the correct data.

**Behind the scenes**

- The pipeline now applies stronger cross-stage consistency checks before rendering generated insight text.
- Cache-key parity was tightened so authoring changes trigger fresh AI output when they should.
- Two focused PBIP demo pages are included for single-space and supervisor scenarios.
- The trace pane exposes stage-level prompt and SQL detail to speed up troubleshooting without changing the customer-facing experience.

---

### Session 49 — 2026-04-29 → 2026-04-30 — AI Insights live-test marathon: 22 commits — bug fixes · header redesign · prompt wiring · multi-section pre-config · dark-mode polish · empty-response hardening · IDEA-037 hybrid pipeline (4 phases)

**Status**: Shipped. 22 commits 49.1 → 49.20 across two days. Live-test gold-standard output captured. IDEA-037 (hybrid Insights authoring) shipped end-to-end through phase 4 (AI-assisted introspection). Session 50 will tackle IDEA-038 (Setup tab cockpit refactor — split AI Insights / Chat into separate sub-tabs, push generic infra back to format pane, decouple settings).

**Scope**: An end-to-end live-test loop that started with three reported bugs and a space-optimisation request, then expanded into a header redesign, the long-overdue `insightsPrompt` wiring, multi-section pre-configuration of all 5 PBIP demo visuals, modal fit-to-page + dark-mode contrast pass for both the ProgressIndicator and the Setup modal. Mid-session an external LLM service also applied a global rename sweep across the codebase — audited, dangerous logic changes reverted, intentional cosmetic changes kept.

**Tests**: 653 vitest · 103 jest · tsc clean throughout. `.pbiviz` 251.9 KB deployed to `PBI/DwD_PBI_Demo.Report`.

#### 49.1 → 49.3 — Initial three bug fixes

- `[FIX]` **BUG-016** (`49.1`) — Bogus trend arrows in AI Insights narrative. Three cases: year numbers (2017) tagged green ▲, sentences starting with "Increase" tagged ▲, mixed ▲/▼ in same line rendered as directional. Fix: `SECTIONS_NO_TREND_PILLS` set suppresses pills in RECOMMENDED ACTIONS / ACTIONS / DRIVERS; `isMeasurementNumber()` rejects years (1900–2099) and bare integers; `normaliseAmbiguousArrows()` replaces mixed ▲/▼ pairs with ↔. `inlineFormat` and `renderNarrative` made section-title-aware.
- `[NEW]` **IDEA-031 + IDEA-032** (`49.2`) — Insights pane space optimisation. Toolbar collapsed to slim 32px `Adjust ▾` expander (localStorage persists state). Follow-up suggestion chips moved from Insights pane to Chat tab's "Try asking" strip (`.gn-pill--from-insights`, accent-tinted, single-use). `gn-insights-followups` block and "Ask a follow-up" CTA removed from Insights view.
- `[FIX]` **BUG-017** (`49.3`) — Insights→Chat follow-up had no conversation context. Fix: `insightsStage1ConvId` state captures stage-1 `conversationId` per space in `runStage(0)`; from-Insights chip click pre-seeds `conversationMap[spaceKey]` via `conversationIdOverride` option on `runAssistant`. Confidence pill demoted from chat header to Developer Tools modal (`gn-dev-confidence-row`).

#### 49.4 — External LLM audit

- `[TRIPWIRE]` **External LLM codebase sweep** — an external LLM applied a global rename ("Genie" → "AI"/"AI for BI") across ALL source files including `visual.tsx`, `genie.ts`, `visual.less`, `visualHelpers.ts`, `insightsCache.ts`, `connectionMatrix.ts`, `progressVocab.ts`. The `visual.tsx` changes introduced a critical regression: `hasOverride = !!promptText` collapsed the 5-stage insights pipeline to a single stage whenever `insightsPrompt` was set in settings. All 7 core files reverted to HEAD; cosmetic-only changes in 7 setup/config files audited and kept. **Before allowing any external LLM to touch source files, verify it is doing comment-only edits — run `git diff HEAD` and read the logic diff before accepting.**
- `[UPDATED]` **49.4** — Compact Insights/Chat message header: removed `gn-msg-avatar` "G" and `gn-ai-badge` "AI-generated" badges, sender label changed "Genie" → "AI for BI", `gn-msg-header--compact` applied. Setup tab cosmetic renames kept from sweep: Section G labels, validation messages, hint text, JSDoc.

#### 49.5 → 49.7 — `insightsPrompt` properly wired

- `[NEW]` **49.5** — `insightsPrompt` setting now functional. When non-empty it collapses the 5-stage pipeline to a single Genie call (author owns the output structure). Priority: `runtimeOverride` (chip / Adjust box) > settings `insightsPrompt` > default 5-stage pipeline. `computeInsightsCacheKey` includes `insightsPrompt` so a Setup tab change busts the cache.
- `[FIX]` **49.6** — Pill suppression logic flipped to allowlist. New `SECTIONS_WITH_TREND_PILLS` set (HEADLINE, KPI SNAPSHOT, TRENDS, RISKS, PERFORMANCE, METRICS, SCORECARD, SUMMARY, OVERVIEW, KPI). All other sections — including custom ones authored via `insightsPrompt` — default to no-pill so imperative/narrative text is never decorated.
- `[DOCS]` **49.7** — `insightsPrompt` field popover rewritten with full guide: two modes (blank vs set), section-heading authoring (`## SECTION NAME`), example prompt (REVENUE SUMMARY · REGIONAL BREAKDOWN · KEY RISKS), trend-pill keyword list, runtime priority, cache bust behaviour, no-effect-in-Chat-only note.

#### 49.8 → 49.11 — Header + run-state redesign

- `[UPDATED]` **49.8** — Single-row header with optional logo+title (only renders when `headerTitle` set), tab pills with icons, `Adjust ▾` peer pill, status capsules right-aligned. Active tab solid-filled accent. Slim ghost meta strip below: clock + copy + refresh, right-aligned. Timestamp switched from relative ("33 min ago") to absolute clock format ("06:17 am").
- `[UPDATED]` **49.10** — Header split into two rows. Row 1 = branding + connection capsule. Row 2 = tabs + Adjust + run-state cluster (meta strip + ProgressIndicator capsule). Removed the Scope-only / UC-enforced security badge from the header (still reachable via Connected pill modal). Explicit `.gn-shell--dark` overrides for `.gn-header-adjust` (was invisible against dark surface). New `collapseEarly` prop on ProgressIndicator collapses the moment first content paints, not on full pipeline completion. "AI for BI · just now" sender row removed from Insights bubble; View SQL toggle floats top-right of bubble via new `--floating` modifier.
- `[FIX]` **49.11** — Killed duplicate ProgressIndicator (in-bubble render at line 2025 was rendering alongside the new always-on render — both showed "Done · Step 1 of 1"). Meta strip + ProgressIndicator capsule moved into header row 2's right side. Step-list dropdown on chevron-expand pops as absolute-positioned overlay anchored below the chevron so row 2 height stays fixed.

#### 49.12 — Multi-section pre-configuration

- `[CONFIG]` **49.12** — Replaced 6-bullet board-ready summaries with structured `## SECTION`-headed prompts in all 5 PBIP demo visuals:
  - `pg_genie_single` / `direct` / `gateway` — 7-section Sales Performance briefing (HEADLINE → KPI SNAPSHOT → REGIONAL BREAKDOWN → CATEGORY MIX → OPPORTUNITIES → RISKS → RECOMMENDED ACTIONS)
  - `pg_genie_multi` — 7-section cross-domain pulse (CROSS-DOMAIN HEADLINE → 4 PULSE tables → CROSS-DOMAIN INSIGHTS → RECOMMENDED ACTIONS)
  - `pg_supervisor` — 5-section executive briefing (EXECUTIVE SUMMARY → SCORECARD → TOP DRIVERS → EMERGING RISKS → STRATEGIC ACTIONS)
  - All prompts use pipe tables for quantitative sections, bullets for narrative/risk, numbered lists for actions. Trend-pill keywords aligned with `SECTIONS_WITH_TREND_PILLS`.

#### 49.13 → 49.15 — Polish pass

- `[UPDATED]` **49.13** — Setup modal sized for fit-to-page (96% width / max 1280px / 92% height, was 760px max). Author-only zoom toggle in modal header — pill cycles 100% → 90% → 80% via `gn-modal-body--zoom-{90|80}` CSS class on `.gn-setup-advanced-section`, persisted in `localStorage["dwd.setup.zoom"]`. Themed scrollbar in dark mode (transparent track + 28% white thumb).
- `[FIX]` **49.14** — Two regressions caught in live test. (1) Elapsed timer wiped to 0:00 on completion — the busy effect was resetting `insightsElapsedMap` to 0 the moment `insightsBusy` flipped false. Fix: don't reset on completion; freeze at last tick; reset to 0 only at start of NEW run. (2) "Step 1 of 1" noise on single-stage runs — hide the step counter when `total > 1` only.
- `[FIX]` **49.15** — Comprehensive dark-mode contrast for the entire `ProgressIndicator` widget. Previously had ZERO `.gn-shell--dark` overrides — collapsed capsule worked by accident, but the chevron-expanded step-list dropdown (which 49.13 explicitly gave a dark background) had dark default text on dark background, totally invisible. Added overrides for `.gn-progress` bg/border/text, `.gn-progress--complete/failed` variants, all text variants (active-label, meta, step-label, sublabel, step-count, step-elapsed), chevron toggle, progress-bar track.

#### Live-test gold-standard output (49.15 verification)

A captured run of the Sales Performance Copilot single-page test produced a clean 7-section response with: bold ▲ trend arrow on +20.4% headline, well-formed pipe tables for KPI/REGIONAL/CATEGORY, footnote bullet listing profit-negative sub-categories, ≤25-word numbered actions with imperative + target + magnitude. End-to-end pipeline — prompt → Genie → render → pills (allowlist-driven) — confirmed working as designed.

#### Open threads / next sessions

- `[DOCS]` IDEA-034 (prompt-side rendering) — parked medium priority. Revisit alongside BackendAdapter (IDEA-023) in Sprint B.
- `[OPEN]` Azure App Service hosting — discussed Sprint B-territory. F1 free tier is viable for personal demos at $0/month; bumps to B1 ($13/mo) needed for Always-On / AAD Easy Auth in real pilots. Server.js already supports `process.env.PORT` patterning; main work is config (env var migration from `config.json`) + Bicep templates + GitHub Actions CD.
- `[OPEN]` Other 4 PBIP pages (Direct, Gateway, Multi, Supervisor) have new tailored multi-section prompts deployed but were not eyeballed in this session. Worth a 5-min sweep next session.
- `[OPEN]` Merge Session 48–49 work to `main` after final QA pass on all 5 pages.

#### 49.16 — Empty-response hardening + cache prefix bump

- `[FIX]` **49.16** — Empty Genie response → soft-fail instead of blank panel. When Genie returned empty content (or clarifier-only that `extractAndStripClarifiers` stripped to empty), `runStage` was marking the stage "done" while leaving message status "RUNNING" — the render branch matched (status=RUNNING && empty content) and returned `null`, leaving the user staring at a blank panel with the capsule showing "✓ Done" and no retry path. Fix: detect single-stage empty response → mark FAILED with diagnostic copy + Retry button via existing FAILED branch. Multi-stage runs: same treatment when ALL parts settle empty. Render-path safety net: even when upstream state lies, the no-content branch checks busy=false AND every stage in done|error → renders "⚠️ Empty AI response" placeholder with Retry instead of `null`. CACHE_PREFIX bumped v1→v2 to invalidate any stale empty-content entries from earlier broken builds.
- `[REVERTED]` Tests/genie.test.ts and tests/insightsCache.test.ts orphan edits from external LLM sweep (referenced non-existent `contextFingerprint` API) — reverted to HEAD. 645 vitest green again.

#### 49.17 → 49.20 — IDEA-037 — Hybrid Insights authoring (the cornerstone of dataset portability)

The dataset-bias problem (Region/Category coupling in deployed prompts) is now structurally solved. Author authoring becomes a three-layer hybrid: visual auto-builds universal sections (HEADLINE, KPI SNAPSHOT, TRENDS, RISKS, RECOMMENDED ACTIONS) with bound-binding context auto-injection; author adds domain language via two new fields; AI can introspect the data and propose both fields with one click.

- `[NEW]` **49.17 phase 1** — Hybrid pipeline data model + synthesizer + wiring. New `GenieVisualSettings` fields: `insightsDomain` (string, e.g. "Sales Performance"), `insightsCustomSections` (JSON-stringified array of `{name, instruction}`). New `buildHybridInsightsStagePrompts()` in `visualHelpers.ts` produces a multi-stage pipeline: HEADLINE+KPI → TRENDS → {N custom sections} → RISKS → RECOMMENDED ACTIONS. Universal sections coloured by `insightsDomain`; bound dims/measures auto-injected. New `parseCustomSections()` defensive JSON parser (silently degrades to universal-only on malformed input). Priority chain: runtime override → legacy `insightsPrompt` (escape hatch) → hybrid (NEW DEFAULT) → default 5-stage. All 5 demo PBIP pages reconfigured (cleared `insightsPrompt`, set `insightsDomain` + tailored `insightsCustomSections` per page).

- `[NEW]` **49.18 phase 2** — Polished Setup tab UX. New `<DomainPicker>` (12-domain preset dropdown + "Custom…" escape), `<CustomSectionsEditor>` (Add/Edit/Delete/Reorder UI replacing raw JSON textarea), `<HybridPreview>` (collapsible synthesised stage prompt preview with `[bound dimensions]` / `[bound measures]` placeholders). All wired into Section A.

- `[NEW]` **49.19 phase 3** — Authoring mode radio with strict-additive semantics. New `insightsAuthoringMode` setting (`"manual" | "preset" | "ai-assisted"`, default `"preset"`). Drives BOTH which fields are visible AND which path `runInsights` takes at runtime. All three settings (`insightsPrompt`, `insightsDomain`, `insightsCustomSections`) persist independently — switching modes never loses prior work. Section A now opens with the radio at top; mode-driven field visibility (preset/ai-assisted → Domain + Sections + Preview; manual → legacy prompt textarea).

- `[NEW]` **49.20 phase 4** — AI-assisted introspection wired end-to-end. New `GenieClient.suggestInsightsConfig({measures, dimensions, sampleContext})` method. Sends a structured introspection prompt via existing `startConversation` + `waitForMessageWithProgress` (no new endpoint; works through proxy/direct/supervisor/cloud-AI). Uses `intent: "performance"` so the call doesn't pollute conversation history. New exported `parseInsightsConfigSuggestion()` defensive JSON parser (strips code fences + preamble, finds first balanced `{ … }` block, coerces fields with strict shape validation). New `<AiAssistedSuggestionPanel>` in Setup → Section A: idle / loading / ready / error states; auto-fires on first mount with empty fields; result panel shows domain card with confidence-coloured left-border + rationale, suggested sections list with per-card "+ Add" + "Apply all" / "Dismiss" actions. Callback threaded App → SetupPanel → SetupEditFlow → SetupStep5 → AiAssistedSuggestionPanel.

#### Plan for Session 50 — IDEA-038 — Setup tab cockpit refactor

User feedback at end of Session 49: *"the setting page should have separate page for AI Insight setting, let's not club everything... whatever settings are generic should come to Power BI format pane only... let's keep all the configuration separate, remove dependencies between AI Insights and Chat... like a aeroplane cockpit (so overall we make the engine separate)"*. Architectural validation passed; agreed to schedule as Session 50 fresh-start work.

**Three architectural separations:**
1. **Generic-vs-feature settings** — generic infrastructure (connection, auth, RLS/OLS, theme, layout, dev surfaces, `enabledFeatures` gate) returns to the Power BI format pane. Feature-specific authoring (Domain, Custom Sections, AI mode, KB rules, prompts) stays in the in-visual Setup tab.
2. **Feature-gated Setup tabs** — driven by `enabledFeatures`. Both → two sub-tabs (AI Insights / Chat). Single feature → single dedicated Setup tab.
3. **Zero coupling** — even at the cost of duplication. AI Insights and Chat each get their own `domainGuidance`, `genieFields`, `sendContextToGenie`, KB toggles. Optional global preamble field shared by both. No more conditional "no effect in mode X" hints.

**Phase plan (~7-9 days, can pause between phases):**

| Phase | Scope | Effort |
|---|---|---|
| **49.21** | Architecture spike — taxonomy doc, skeletons, NO code execution beyond spec | 0.5 day |
| **49.22** | Settings model duplication + migration logic (legacy → new field copies) | 1 day |
| **49.23** | Format pane reshuffle — generic infra moves out of Setup tab | 1 day |
| **49.24** | Setup shell + tab split — `setupShell.tsx` renders sub-tabs based on `enabledFeatures` | 1 day |
| **49.25** | AI Insights Setup module — vertical guided flow with all IDEA-037 components | 1 day |
| **49.26** | Chat Setup module — multi-space, supervisor, Genie sync, history | 1 day |
| **49.27** | runInsights / runAssistant rewiring — read scoped settings | 0.5 day |
| **49.28** | Test rewrites + cleanup of legacy single-field paths | 1 day |
| **49.29** | Documentation + commit | 0.5 day |

**Settings taxonomy (proposed)**: see IDEA-038 in AGENDA.md for the per-setting home table.

#### Session-end status

- **Local services**: proxy at `127.0.0.1:8787` healthy (HTTP 200, 16ms, 6 profiles loaded, anonymous auth, configSource: config.json). User can validate the deployed PBIP without restarting anything.
- **Build**: 645 vitest · 103 jest · tsc clean · lint clean · pbiviz packaged at 259.9 KB · re-deployed to PBI/DwD_PBI_Demo.Report/CustomVisuals.
- **Branch**: `feature/setup-advanced-fields` (still NOT merged to `main` — Sessions 47, 48, 49 all pending merge).
- **Last commit**: `74470d4` — IDEA-037 phase 4 — AI-assisted introspection wired end-to-end.

---

### Session 48 — 2026-04-28 — Setup Step 5 redesign: feature gate · per-field popovers/previews/status · step-level search/diff/JSON · validation engine · presets · Guided wizard · Section G Genie space sync (Phase A + Phase B)

**Status**: Shipped, 14 commits across 48.0 → 48.16. Tests at **645 vitest / 78 jest / tsc clean**. `.pbiviz` packaged at 249.6 KB and deployed to the `PBI/DwD_PBI_Demo.Report` sandbox. Smoke tests not run this session (proxy not running locally — environment, not regression).

**Scope**: massive expansion of Step 5 from "70 fields in 6 collapsible sections" (Session 47) to a self-documenting, self-validating, mode-switching configuration surface with bidirectional Genie-space sync. The form is now usable by first-time authors via the Guided wizard, by power users via search + presets + JSON export/import, and by Genie-space owners via Load/Push/Diff against the upstream `serialized_space`.

**Branch**: continues on `feature/setup-advanced-fields`. Session 47 was 7 commits 47.1 → 47.7; Session 48 is 14 commits 48.0 → 48.16. No merge to main yet.

- `[NEW]` Section 0 · Enabled features gate (IDEA-022). New `EnabledFeatures` type (`"both" | "insightsOnly" | "chatOnly"`) + `enabledFeatures` field on `GenieVisualSettings`, declared in [capabilities.json](genieChatVisual/capabilities.json), added to `SetupDraft`, rendered as a 3-radio card at the top of Step 5. Tab strip in `visual.tsx` is hidden when only one feature is enabled. Auto-fire AI Insights effect is skipped in `chatOnly` mode so no Genie calls fire on visual load.
- `[NEW]` `genieChatVisual/src/setupStep5.tsx` (~2000 lines) — extracted from `visual.tsx` with full per-section migration to shared `<FieldRow>` / `<FieldHelp>` / `<FieldPreview>` / `<SectionStatus>` / `<SectionIntro>` / `<SectionToolbar>` / `<SectionPresetsMenu>` / `<SectionValidationResults>` primitives. `STEP5_FIELDS` metadata table covers all editable fields across Sections 0 + A through G — single source of truth powering search, diff, presets, validation.
- `[NEW]` Per-field rich popovers — every field in Sections A-F has an `(i)` button opening a click-to-pin card with what-it-does, scope, no-op modes, "good value" recipes. ESC or × closes. Native `title=` tooltip mirrors the hint text for keyboard/focus-only users.
- `[NEW]` Live preview chips — domain guidance shows char/line count, genieFields shows rule count, insightsPrompt shows "Custom prompt active" / "Using default", cache TTL shows "Cached for 30m", multi-space master shows "{N} additional ({N+1} total)", security shows the resulting badge ("🛡 Scope-only" / "🔒 UC-enforced (service)" / "🔐 UC-enforced (per-user)") mirroring `visual.tsx`'s badge logic.
- `[NEW]` Section status badges in summary rows — defaults / customised / incomplete / error states. Driven by `countCustomised` (state) + `validateSection` (severity).
- `[NEW]` Step-level search bar (sticky) — case-insensitive substring match on label, hint, or name. Auto-opens matching sections, hides non-matching. Hit count + clear button.
- `[NEW]` Step-level summary card — "X of N customised · Y sections need attention" with global toolbar: Export JSON (clipboard, customised fields only), Import JSON (paste modal with parse-error feedback), Show diff (side-by-side default vs current), Reset all (confirm modal).
- `[NEW]` `genieChatVisual/src/setupStep5Validation.ts` — synchronous structural validator + 14 named presets across Sections A-F (Demo defaults / Strict guardrails / Executive briefing / All KB rules ON / Minimal / Stat-only / Shared-PAT-open / UC-service / OBO-full / Single space / HSE 4-space / Author mode / Publish-ready). Per-section Validate button toggles `validationOn`; findings render inline with severity icons.
- `[NEW]` `Step 5 mode toggle` (Advanced ↔ Guided) — segmented control in the step header. Persisted to localStorage. Advanced form renders behind `display: none` in Guided mode so React preserves search/validation/open state across mode flips.
- `[NEW]` `genieChatVisual/src/setupStep5Guided.tsx` — 7-page wizard (Enabled features · Domain · Insights & KB · Security posture · Multi-space · Trusted SQL · Review). Smart-default helpers: `inferDomainGuidanceStub(draft)` produces a templated stub varying by connection mode; `suggestEnabledFeatures(draft)` exported for future smart pre-selection. Page navigation persisted to localStorage. Conditional reveal: Page 5 auto-skipped on "single space" pick, Page 6 auto-skipped for cloud-AI modes. Review page groups customised fields by section with "✎ Edit in Advanced form" jump links that flip mode AND force the target section open via `setOpenSections`.
- `[NEW]` `genieChatVisual/src/genieSpaceTypes.ts` — TypeScript shapes for the v2 `serialized_space` payload, verified live against an HSE space via `databricks genie get-space --include-serialized-space`. Includes `generateGenieHexId()`, `isValidGenieHexId(s)`, `extractParameterKeywords(sql)`, `countInstructionSlots(space)`, `parseSerializedSpace`, `stringifySerializedSpace`.
- `[NEW]` `genieChatVisual/src/genieSpaceSync.ts` — XHR-only `fetchSpace(target)` + `computeDiff(upstream, draft)`. Supports Direct (PAT to Workspace URL), Proxy (passthrough), Gateway. 15s timeout. Computes per-instruction-kind diffs (added / removed / modified).
- `[NEW]` `proxy/server.js` `/assistant/space-fetch` (GET) and `/assistant/space-update` (POST) — Genie space passthrough routes. Already gated by `rateLimitMiddleware` + `sharedKeyMiddleware` via the `/assistant` prefix (BUG-015 invariant). Light validation on the write path: rejects non-v2 or unparseable serialized_space before forwarding to Databricks.
- `[NEW]` Section G — Genie space sync editor (`genieChatVisual/src/setupStep5SectionG.tsx`):
  - **G.1 · Text instructions** — list of textareas with reorder/remove. Each entry's 32-char hex ID surfaces in the legend; malformed IDs get amber warnings.
  - **G.2 · Sample questions** — list of single-line inputs.
  - **G.3 · Trusted SQL examples** — full editor with parameter table (keyword + display name + 5 enum types). On SQL textarea blur, auto-extracts `:name` tokens and populates parameter rows. Two warning conditions: missing-declaration (SQL has `:name` no row) and orphan-row (row exists, not in SQL).
  - **Slot count guard** — "{N} of 100 instruction slots used" indicator with amber at 80, red at 100 (Genie's hard cap on text_instructions + example_question_sqls combined).
- `[NEW]` Section G sync toolbar — Load from Genie · Show diff (with N added/modified/removed counts) · Push to Genie. Push opens a confirm modal that surfaces target spaceId, mode, profile, and change summary — destructive operation on shared infrastructure. Updates `lastSpaceSyncAt` on success, refreshes upstream cache so subsequent diff is empty.
- `[NEW]` `genieSpaceSync` field group on `GenieVisualSettings` (visible: false) — operational settings stored as JSON strings (`genieTextInstructionsJson`, `genieSampleQuestionsJson`, `genieExampleSqlsJson`) plus `lastSpaceSyncAt: number`. Round-trips cleanly via the standard persistProperties path.
- `[REFACTORED]` Step 5 visual.tsx footprint reduced by 484 lines (extracted entire Section 0 + A-F markup into `setupStep5.tsx`). The `<SetupStep5>` component takes draft + setField/setBool/setNum as props.
- `[NEW]` Test suites — `setupStep5.test.ts` (17 cases · metadata invariants, customised predicates, section coverage, scope/noOp typing, preview functions), `setupStep5Validation.test.ts` (15 cases · validators, validateAll, presets), `genieSpaceSync.test.ts` (17 cases · parse/stringify round-trip, ID generator + validator, parameter extraction, slot counting, diff op detection). `setupDraft.test.ts` extended with Section 0 + Section G fields + format-pane carry-over assertions.
- `[FIX]` `genieChatVisual/style/visual.less` — replaced two `lighten()` LESS function calls with hex/CSS-variable literals; LESS can't evaluate `lighten()` against a `var(--gn-accent)` reference.
- `[OPS]` `.pbiviz` packaged via `build.ps1` (Node 20.19.1 portable, lint+tsc clean) and deployed to `PBI/DwD_PBI_Demo.Report/CustomVisuals/genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5/`. Other Sample sandboxes referenced in CLAUDE.md don't exist on this branch.
- `[TRIPWIRE]` Genie Space write path is destructive and visible to every viewer. Push button is gated UI-side (confirm modal with summary) but the proxy trusts the visual to have done so. If a future feature lets the visual auto-push without confirmation, surface a stronger gate at the proxy layer (admin-only key, additional header, etc.).

**Tests this session (all green at session pause):**
- vitest: **645 tests** (was 592 at start of Session 48, +53 new across setupStep5 metadata, validation, Section G sync, setupDraft Section G fields).
- jest (proxy): **78 tests**, unchanged — new proxy routes inherit existing rate-limit + shared-key tests via the `/assistant` prefix; per-route assertions deferred to a follow-up.
- TypeScript: clean across the entire visual project.

**Live-test pending in PBI Desktop**: open `PBI/DwD_PBI_Demo.pbip` → Setup capsule → Edit Configuration → Step 5. Exercise: mode toggle (Guided ↔ Advanced), Section 0 radio + tab-strip hide behaviour, every section's (i) popover, search bar (try `kb`, `multi`, `supervisor`), step-level Export/Import JSON, Section G Load from Genie + Show diff (requires running proxy + valid spaceId).

**Next**:
- Live-test in PBI Desktop, capture any UX feedback into FEEDBACK_TRACKER.
- Add proxy jest assertions for the two new `/assistant/space-*` routes (BUG-015 follow-up — every cost-bearing route should have a matching test confirming both middlewares are mounted).
- Optional: wire the per-field Validate stubs in Section A-F (currently `disabled` — popovers explain that). The validation engine already runs on every keystroke; the per-field stubs could add async checks (multi-space slot ping, supervisor endpoint HEAD probe, SQL example dry-run via warehouse).

---

### Session 47 — 2026-04-27 — Setup tab Step 5 "Advanced configuration" — full operational field exposure

**Status**: Shipped. Until this session, the in-visual Setup tab covered only the 8 connection fields (Steps 1–4: Transport / Backend / Details / Validate). Every other persisted operational field — domain guidance, AI Insights prompt, knowledge-base toggles, security badges, multi-space slot config, supervisor agent config, dev-surface toggles — was effectively unreachable for an author who hadn't hand-edited the PBIP `visual.json`. Step 5 closes that gap by exposing **all 70 operational fields** across 5 collapsible sub-sections, while keeping presentation (header, theme, UI scale) in the Power BI format pane per the agreed direction.

**Branch**: cut from Session 46 base (`42960a5`) onto a fresh `feature/setup-advanced-fields`. Built and committed in seven incremental commits (47.1 → 47.7) so each sub-section was validated end-to-end before the next went in.

- `[NEW]` `genieChatVisual/src/visual.tsx` — `SetupDraft` type expanded from 8 fields to **83 fields** (all operational keys; theme + header/display kept in format pane). New helper `setupDraftFromSettings(s: GenieVisualSettings): SetupDraft` is the single source of truth for draft hydration — used by both the App-level `useState` initializer and the persisted-settings re-sync `useEffect`. Effect dependency simplified to a JSON-string signature so unrelated theme/header tweaks no longer re-run the full draft re-sync.
- `[NEW]` `genieChatVisual/src/visual.tsx` — `SetupEditFlow` Step 5 "Advanced configuration" section. Each sub-section is a `<details>` accordion (native HTML, no extra state) with chevron rotation on open via CSS transform. Sub-sections:
  - **A · AI behaviour** — `genieFields` (textarea, 3 rows), `domainGuidance` (textarea, 8 rows, monospace), `sendContextToGenie` (toggle), `insightsPrompt` (textarea, 4 rows), `insightsCacheTtlMinutes` (select 0/5/15/30/60/120), `refreshInsights` (toggle). Opens by default since this is the most-edited operational area.
  - **B · Knowledge base** — `kbEnabled` (master toggle), `kbChartRules`, `kbStatRules`, `kbReportingRules`. Sub-toggles `disabled` when master is OFF — visually clear the rules have no effect without the master enabled.
  - **C · Security & access** — `authMode` (select sharedPat/oauthObo), `ucRowFiltersEnforced`, `ucColumnMasksEnforced`. Hints emphasise "this is a declaration, not enforcement — Unity Catalog still does the enforcement" so authors don't confuse the badge for an access control.
  - **D · Multi-space** — `multiSpaceEnabled` (master toggle), `multiSpaceCount` (select 1-9 additional). Per-slot fieldset card × `multiSpaceCount`, rendered only when the master is enabled. Each card has 5 fields (label, proxy profile, Genie Space ID, workspace URL, access token). Reducing the count hides the higher slots without losing their persisted values — bumping the count back up restores them.
  - **E · Supervisor** — `supervisorEndpoint`, `supervisorAgentName`, `supervisorSynthesisProfile`, `supervisorAutoFusion`, `supervisorSynthesisPrompt` (textarea, 5 rows). Hints distinguish remote-agent endpoint vs local proxy-side cross-source fusion.
  - **F · Developer surface** — `devMode`, `showSql`, `showTrace`, `showGuidedFilters`, `allowReportActions`. Each hint flags which connection modes the toggle has no effect under (e.g. `showSql` for cloud-AI backends, `showTrace` for direct mode).
- `[REMOVED]` Step 5 sub-section H "Header & display" was scaffolded in 47.1 but pulled in 47.6. Per the CLAUDE.md tripwire ("operational config in the Setup tab; presentation in the format pane"), `headerTitle`, `headerSubtitle`, `uiScale`, `compactMode`, and `showSetupAccess` are exposed in the Power BI format pane Header & Layout group — duplicating them would have been pure duplicate UI. The 5 fields stay in `SetupDraft` so the Apply persistProperties payload doesn't silently null them out; they round-trip unchanged.
- `[NEW]` `genieChatVisual/src/visual.tsx` — `setBool(name, value)` and `setNum(name, value)` helpers alongside the existing `setField(name, value)` for boolean / numeric draft updates. Type-safe via `keyof SetupDraft`.
- `[NEW]` `genieChatVisual/style/visual.less` — accordion + form CSS:
  - `.gn-setup-step--advanced` (column-flex container)
  - `.gn-setup-advanced-section` `<details>` styling (pointer cursor, hidden native marker, custom `▸` chevron rotated 90° on `[open]`)
  - `.gn-setup-advanced-summary-hint` (right-aligned 11px muted hint inside summary)
  - `.gn-setup-advanced-body` (border-top, 12px gap)
  - `.gn-setup-multispace-slots` + `.gn-setup-multispace-slot` (fieldset cards with accent-coloured legend)
  - `.gn-setup-advanced-footnote` (dashed-border callout under Step 5 explaining where presentation settings live)
  - `.gn-setup-field-optional` (light-grey "(optional)" marker after labels)
  - `.gn-setup-field--toggle` (inline checkbox+label, 16×16 accent-coloured checkbox)
  - Textarea baseline (resize-vertical, monospace 12px)

**Power BI sandbox redeployed** — `PBI/DwD_PBI_Demo.Report/CustomVisuals/genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5/resources/genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5.pbiviz.json` updated from the new `.pbiviz` (221.1 KB).

**Validation:** visual vitest **492/492** unchanged across all 6 commits · proxy jest 78/78 unchanged · tsc + lint clean every step · `.\build.ps1` PASS each commit · `.pbiviz` grew 215.4 → 221.1 KB across the section additions (+5.7 KB for ~70 input controls).

**Live-test plan**
1. Open `PBI/DwD_PBI_Demo.pbip` in Power BI Desktop.
2. Click the Connected/Managed status capsule → Developer Tools → Setup tab.
3. Click **Edit Configuration** → scroll to Step 5.
4. Section A opens automatically — try editing **Domain instructions** with business rules + a Formatting Standards table, set **Custom AI Insights prompt**, change **AI Insights cache TTL** to 5 min.
5. Click **Apply Changes** → save the report (Ctrl+S).
6. Close + reopen the .pbip → confirm the Setup tab shows the same values you entered (round-trip).
7. Switch to AI Insights tab → confirm the new prompt is what's running.
8. Section D — turn ON multi-space, set count to 3, fill labels/spaceIds for slots 2–4, Apply, save, reopen, confirm the multi-space tab strip in the visual header shows the new labels.
9. Sections B/C/E/F — exercise each toggle / dropdown to confirm persistence.

**`[TRIPWIRE]` — `setupDraftFromSettings` is the single source of truth**
If a new field is added to `SetupDraft`, it MUST also be added to `setupDraftFromSettings` and to the `setupDraft` initial-state references in `App`. Otherwise the field defaults to `undefined` and Power BI persists it as a blank — silently nulling out whatever was previously there. Never write a `useState(() => ({ ... }))` literal that diverges from the helper; both call sites should call the helper.

**`[TRIPWIRE]` — Section F header/display fields stay in format pane**
The 5 header/display fields are intentionally NOT in Step 5. The Power BI format pane Header & Layout group is their authoring surface. They DO live in `SetupDraft` (because Apply writes the entire draft) — removing them from the draft would mean a Setup-tab Apply silently nulls them. Keep them in the draft, NOT in the UI, and don't add a "Section H" UI without first deciding to remove them from the format pane.

**`[TRIPWIRE]` — Multi-space slot count is bounded `[1, 9]`**
The slot rendering uses `Math.min(Math.max(draft.multiSpaceCount, 1), 9)`. A bad persisted value (0, negative, > 9) is clamped at render time so we never crash on `Array.from({ length: -3 })`. Keep the clamp; don't trust the format-pane dropdown to be the only validator.

**`[TRIPWIRE]` — `<details>` accordion uses native browser state**
Section A is `open` by default; the rest start closed. The browser tracks open state per element — no React state, no localStorage. Authors editing one section don't have its state wiped by an unrelated re-render. Don't refactor to React-controlled `<details>` unless you also wire persistence; you'll regress UX.

**`[TRIPWIRE]` — Boolean-cast on draft reads inside multi-space slots**
The slot inputs read `String(draft[fns.label] ?? "")` because TypeScript widens `draft[keyof SetupDraft]` to `string | number | boolean`. The `?? ""` handles undefined; `String()` normalises primitives to the input value attribute. Don't drop the `String(...)` — passing a `boolean` to a text `<input value=...>` triggers a React warning.

---

### Session 46 — 2026-04-27 — Generic-supervisor proxy · visual hardening · cost-route auth gap closed

**Status**: Shipped. Three coherent themes landed in one branch — (1) the proxy stops baking the SuperStore demo's profile names / schemas / history table into the code, (2) the visual gains a render-error boundary + several runtime safety nets, (3) every cost-bearing proxy route (LLM / warehouse / supervisor / confidence / cloud-AI) is now behind the rate limiter and shared-key middleware that previously only covered `/assistant`, `/warehouse`, `/feedback`, `/history`.

**Theme 1 — Proxy generic-ification (multi-tenant ready)**
- `[NEW]` `proxy/server.js` — `defaultSupervisorSpaces(profiles)` returns every configured non-supervisor profile. Used as the fallback for `supervisor.spaces` when the deployer hasn't set `SUPERVISOR_SPACES` or a `spaces[]` entry in `config.json`. Lets a customer with arbitrary profile names (`finance`, `risk`, `treasury`) get a working supervisor without maintaining a parallel list. Both `envConfig()` and `mergeConfigWithEnvironment()` use it.
- `[REMOVED]` Hardcoded `addSpaceProfile('sales' / 'customer' / 'ops' / 'hse', …)` block in `envConfig()`. Replaced with the existing generic `loadEnvProfiles()` (IDEA-016 phase 2) layered per-field over `config.json` profiles.
- `[REFACTORED]` `SPACE_SCHEMAS` → `LEGACY_DEMO_SCHEMAS` + new `getSchemaForProfile(profileName)` resolver. Prefers `profile.schemaContext = { domain, grain, salesColumn, profitColumn, keyColumns[] }` from config; falls back to the bundled demo's hardcoded schemas only when the profile name is `sales` / `customer` / `ops` / `hse` and no override is set. `domainHint()`, `buildSchemaContext()`, and `structuralConfidence()` all route through the resolver.
- `[NEW]` `proxy/server.js` — `resolveSyntheticIndicators(profileName)` replaces a hardcoded `syntheticFields` list inside `structuralConfidence()`. Customers configure `profile.syntheticIndicators = { columns: string[], message?: string }` in config; the legacy demo names still get their bundled list as a fallback. `LEGACY_DEMO_SYNTHETIC_FIELDS` keeps the SuperStore behaviour unchanged.
- `[NEW]` `proxy/server.js` — `supervisorProfile.crossDomainNotes` (string or array) injected into the synthesis prompt as `⚠ <note>` lines. Replaces the baked-in ops-vs-orders hardcoded note. The legacy note still fires only when profiles named `ops` AND any other profile are present and no `crossDomainNotes` is set.
- `[REMOVED]` `DEFAULT_HISTORY_TABLE = 'workspace.databrickspractice.dwd_ai_chat_history'`. `historyTableFor()` now returns `null` when no `chatHistoryTable` is configured. `POST /history` returns `400 { ok:false, error:"Chat history is disabled — no chatHistoryTable is configured for profile '<name>'…" }`. `GET /history` returns `[]` (graceful no-op) so the visual just shows empty history rather than a 500.
- `[NEW]` `proxy/server.js` — `scrubInternalJargon(text)` post-processor over the LLM synthesis output. Belt-and-braces on top of the system-prompt's anti-jargon rules: rewrites `Genie space[s]` → `data source`, `space_id` → `source id`, `agent endpoint[s]` → `data source`, `profile key[s]` → `source label`. Closes the BUG-013 regression risk where the model occasionally still emitted internal terminology despite explicit prompt rules.
- `[UPDATED]` `proxy/server.js` — `runLocalSupervisor` stagger bumped 350ms → 800ms. Iterative-load smoke (multiple supervisor calls in succession) showed 4-helper × 5/min Genie cap cascade-failed at 350ms; 800ms keeps the rolling per-minute count well under the limit. Override per profile via `supervisor.staggerMs`.
- `[UPDATED]` `proxy/config.example.json` — documents `schemaContext`, `syntheticIndicators`, `supervisor.spaces`, `supervisor.crossDomainNotes` with `_doc_*` fields.

**Theme 2 — Visual hardening**
- `[NEW]` `genieChatVisual/src/visual.tsx` — `<VisualErrorBoundary>` wrapping `<App />` at the root. Catches render-time exceptions so a malformed Genie response or unexpected state shape doesn't unmount the whole visual into a blank pane. Renders a friendly error card with a "Try again" button and a collapsible technical-detail `<details>`. `componentDidCatch` logs to console for diagnostics.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — `App` clears `conversationMap` whenever the connection-context key (`connectionMode|host|apiBaseUrl`) changes. Conversation IDs are scoped to (host, space) — reusing a proxy-mode ID against a direct-mode host produces a 404. Message history stays intact; only the routing key resets so the next message starts a fresh conversation in the new context.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — `pruneInsightsCache()` runs once on mount. Without this the localStorage cache grows monotonically (every new key adds an entry, expiry only fires at read time for the SAME key); the 5MB localStorage quota silently fills up after heavy use.
- `[UPDATED]` `genieChatVisual/src/genie.ts` — `pollDirect()` and `poll()` both enforce a 5-minute hard ceiling (`POLL_DEADLINE_MS = 300_000`) with a friendly timeout message ("We're still waiting on a response after 5 minutes — the data source may be slow or busy. Please try again, or simplify the question."). Set ~10s longer than the proxy's stream deadline so the proxy's friendly error event lands first when both are racing.
- `[NEW]` `genieChatVisual/style/visual.less` + `genieChatVisual/src/visual.tsx` — partial-answer banner over the Sources Consulted breadcrumbs. When any helper failed (Genie 5 req/min cap, timeout, transient 429), `MessageCard` renders `⚠ This answer is based on N of M sources — <names> were unavailable. Retry for a full cross-source answer.` so users don't unknowingly act on incomplete supervisor synthesis. CSS class `.gn-breadcrumbs-partial` (warning-tinted left-border).

**Theme 3 — Proxy robustness**
- `[UPDATED]` `proxy/server.js` — `cfg()` parse failures now fall back to the last-good cached config (or env-only if no cache yet) instead of throwing. Mid-edit saves, partial writes, or a stray keystroke in `config.json` no longer take the proxy down for in-flight requests. Errors logged to console; cache timestamp not updated on failure so the next read retries the file.
- `[UPDATED]` `proxy/server.js` — `conversationMap` entries now carry `storedAt`; `pruneConversationMap()` runs hourly via `setInterval(..).unref()` and deletes entries older than 24h. Fixes unbounded Map growth across long-running proxy uptime. Test guard: skips the interval under `NODE_ENV === 'test'` so dangling timers don't keep jest alive.
- `[UPDATED]` `proxy/server.js` — rate limiter (`rateLimitMiddleware`) extended from `/assistant` + `/warehouse` to also cover `/supervisor`, `/confidence`, `/openai`, `/bedrock` (every cost-bearing route).
- `[FIX]` `proxy/server.js` — shared-key auth (`sharedKeyMiddleware`) extended from `/assistant` + `/warehouse` + `/feedback` + `/history` to also cover `/supervisor`, `/confidence`, `/openai`, `/bedrock`. **Previously: a deployment with `sharedKey` set was still open on those four cost-bearing paths.** See BUG-015 for the security finding.
- `[NEW]` `proxy/server.js` — `POST /supervisor/conversations/start-stream` enforces a 290s wall-clock fail-safe via `setTimeout` that emits a friendly `error` NDJSON event and closes the stream. ~10s shorter than the visual's 300s ceiling so the proxy's friendly message lands before the visual races it. Override per profile via `streamDeadlineMs`.
- `[UPDATED]` `proxy/tests/server.test.js` — one test fixture in the BUG-009 suite now sets `chatHistoryTable: 'workspace.test.dwd_ai_chat_history'` so the warehouse-fallback branch is exercised after the demo-coupled `DEFAULT_HISTORY_TABLE` was removed.

**Demo PBIP changes**
- `[UPDATED]` `pg_genie_direct/.../visual.json` + `pg_genie_gateway/.../visual.json` carry temporary demo PAT / host / spaceId / warehouseId for live regression testing. **Per user direction, this is acceptable for the demo branch — the PAT is short-lived.** [scripts/Check-Credentials.ps1](scripts/Check-Credentials.ps1) flags both files; ignore for this branch.
- `[UPDATED]` `pg_genie_multi/`, `pg_genie_single/`, `pg_supervisor/` visual.json — friendlier `headerTitle` + `headerSubtitle` strings (cosmetic).
- `[UPDATED]` `pg_genie_gateway/.../visual.json` — added `DimCustomer.segment` grouping field and `Profit Margin` measure to the data role bindings.

**Validation:** `.\build.ps1` PASS · `.pbiviz` 214.8 KB · vitest **492/492** unchanged · proxy jest **78/78** unchanged · tsc + lint clean · proxy started locally and `/health` returns 200 with all 6 profiles loaded from config.json.

**`[TRIPWIRE]` — `cfg()` cache fallback masks parse errors**
A bad edit to `config.json` no longer takes the proxy down; it logs and serves the last-good cached config. This is a deliberate availability/correctness trade — but it means an operator who edits `config.json` and sees the proxy "still working" may not realise their edit didn't actually take effect. Always check `proxy.err.log` for `[config] Failed to read/parse config.json` after editing, and bounce the proxy after intentional changes to be sure.

**`[TRIPWIRE]` — supervisor stagger is 800ms now, not 350ms**
A 4-helper fan-out spans ~3.2s before the first response arrives. This is intentional — the Genie 5/min/workspace cap means iterative supervisor calls cascade-fail at 350ms. If you reduce stagger for a specific deployment, set it via `supervisor.staggerMs` per profile rather than touching the default; the iterative-load smoke is what locked the new baseline in.

**`[TRIPWIRE]` — `chatHistoryTable` is now strictly required for history**
`POST /history` returns 400 instead of writing to `workspace.databrickspractice.dwd_ai_chat_history`. New deployments without this set will see "history disabled" warnings on every save. The visual handles `GET /history` returning `[]` gracefully, so the user sees an empty history rather than an error.

**`[TRIPWIRE]` — `LEGACY_DEMO_SCHEMAS` and `LEGACY_DEMO_SYNTHETIC_FIELDS` only fire for the demo profile names**
A deployer using non-default profile names (e.g. `finance`, `treasury`) gets no schema-mismatch detection or synthetic-field caveats unless they configure `schemaContext` and `syntheticIndicators` per profile. This is correct — the demo's hardcoded knowledge isn't relevant to other domains. Document this in the deployment guide before any customer rollout.

**`[TRIPWIRE]` — `scrubInternalJargon()` is post-hoc, not the primary defence**
The system prompt still has the explicit anti-jargon rules. The scrubber catches the rare slip where the model emits forbidden terminology anyway. If the model starts emitting *new* jargon variants ("knowledge space", "AI endpoint"), update both the prompt and the regex set, not just one.

**`[TRIPWIRE]` — `<VisualErrorBoundary>` is the only safety net for render throws**
Don't move it down the tree; it has to wrap `<App />` at the root in `Visual.update()` so it catches *every* render path. If you split `App` into multiple roots, each one needs its own boundary.

---

### Session 45 — 2026-04-27 — Chat respects explicit chart-type intent in user questions

**Status**: Shipped. When a business user asks "show me a bar chart of sales by region" or "pie of profit by category", the chat answer now opens directly in the requested view + chart type instead of falling back to the auto-detected default.

- `[NEW]` `genieChatVisual/src/visualHelpers.ts` — `detectViewIntent(question) → { viewMode?, chartType? }`. Order-sensitive matcher: more-specific phrases (`clustered bar`, `pie chart`, `donut`) match before generic ones (`bar`, `chart`). Recognises explicit table, SQL, donut/pie, clustered-bar, bar, line, area, and generic chart cues. New exported types `ForcedViewMode` and `ViewIntent`.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — `ChatMessageViewModel.forcedChartType?: ChartKind`. At message finalisation in `runAssistant`, the user's question is run through `detectViewIntent`. If the requested view is in the response's `availableMessageViews`, it overrides the default; the `chartType` is stored on the message. Both Insights and Chat go through the same path so curated chip prompts work too.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — `GenieChart` accepts an optional `preferredChart` prop. If passed, it becomes the initial chart type (and the controlled value resets when the prop changes via `useEffect`); the user can still manually flip the chart selector dropdown after that. Auto-recommendation kicks in when `preferredChart` is undefined.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — chart render call site passes `message.forcedChartType` to `GenieChart`.
- `[UPDATED]` `genieChatVisual/tests/visualHelpers.test.ts` — 18 new vitest cases under `detectViewIntent — chart-type intent in user questions`. Coverage: 14 explicit-cue questions (bar, donut, pie, line, trend, area, clustered/grouped/side-by-side, generic chart, visualise/visualize, table, SQL), plain analytical questions return `{}`, null/empty input handled, specific phrases beat generic ones (clustered bar > bar), table cue beats embedded chart keyword.

**Validation:** visual vitest **492/492** (was 474; +18) · proxy jest 78/78 unchanged · tsc + lint clean · `.\build.ps1` PASS · `.pbiviz` 214 KB. Redeployed.

**`[TRIPWIRE]` — `detectViewIntent` order matters**
The matcher tests specific patterns before generic ones. Don't refactor to a regex-OR with the same precedence — "clustered bar" must match before "bar", "pie chart" must match before "chart". The test `matches more-specific phrases before more-generic ones` locks this in.

**`[TRIPWIRE]` — Forced view only takes effect when actually available**
A "show as SQL" intent is honoured only when `getAvailableMessageViews` includes `sql` (i.e. the response has SQL + the visual has `showSql` enabled). Otherwise the default view is used. This prevents a user request from breaking a response that doesn't carry the requested data.

**Live-test plan**
1. Open `PBI/DwD_PBI_Demo.pbip` → Proxy · Single Space.
2. In the Chat tab, ask: "show me a bar chart of total sales by region" → answer should render directly in the Chart view with bar selected.
3. Ask: "give me a pie of profit by category" → Chart view with donut selected.
4. Ask: "what were total sales last year?" (no chart cue) → renders narrative as before.
5. Ask: "show this as a table" → Table view (when query result available).
6. The chart-type dropdown remains usable, so the user can still flip charts after the initial render.

---

### Session 44 — 2026-04-27 — Progress polish: auto-collapse · chevron toggle · live sub-status

**Status**: Three small UX refinements after live-test feedback. All shipped.

- `[UPDATED]` `genieChatVisual/src/progressIndicator.tsx` — `<ProgressIndicator>` now auto-collapses the step list on transition into the COMPLETED state (success only — failed runs stay expanded so the breaking step is visible). Tracked via `useRef` of the previous `isComplete` value so the auto-collapse fires once per state transition, not on every re-render.
- `[UPDATED]` Toggle button rewritten as a 22 px circular icon button containing a single SVG chevron. Rotates 180° on toggle via CSS `transform` with a 180 ms ease transition. Hover lifts border + colour to accent. `aria-label` + `title` carry the affordance for screen readers and tooltip. No more "Hide steps" / "View steps" text — much sleeker.
- `[NEW]` `genieChatVisual/src/progressVocab.ts` — `ProgressStep.subLabel` optional field. Lets a step carry a live sub-status (e.g. "Pulling the data…") that renders in muted parens after the polished step verb ("Spotting trends (Pulling the data…)"). Stays visible only on the active step; past steps drop the sub-status to keep the timeline clean.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — new `insightsStageLiveStatus` App-level state keyed `${spaceKey}:${stageIdx}` → friendly Genie label. The Insights `onProgress` callback writes into it on every poll so each stage's sub-status streams live ("Warming up the warehouse…" → "Working out the right query…" → "Pulling the data…"). `insightsProgressSteps` `useMemo` now sets `subLabel` on the active step from this map. Resets per run so old sub-statuses don't bleed across.
- `[UPDATED]` `genieChatVisual/style/visual.less` — `.gn-progress-toggle` rewritten as a circular icon button with rotation animation. New `.gn-progress-sublabel` muted-parens style.

**Credential safety (`scripts/Check-Credentials.ps1`)**
- New PowerShell script scans every tracked file under `PBI/` for `dapi*` (Databricks PAT), `sk-*` (OpenAI), and `AKIA*` (AWS access key) patterns. Reports file + line + match preview, prints the exact `git checkout --` commands to revert. Exit 0 on clean, 1 on leak — wires cleanly into a `.githooks/pre-commit` for opt-in pre-push protection.
- **Why this is needed**: gitignore can't suppress already-tracked files. The Direct + Gateway visual.json files MUST commit blank credentials per the IDEA-018 tripwire, but PBI Desktop saves any in-instance edits back to those files. Authors who fill creds at runtime via the Setup tab and then save the report must revert before pushing — this script catches the accidental case.
- Authors filling Direct + Gateway creds locally for live-test should run the scanner after closing PBI Desktop and before any `git add`. Optionally configure as a pre-commit hook: `git config core.hooksPath .githooks` and add a small `.githooks/pre-commit` shim that calls the script.

**Validation:** visual vitest 474/474 unchanged · proxy jest 78/78 unchanged · tsc + lint clean · `.\build.ps1` PASS · `.pbiviz` 213.6 KB.

**`[TRIPWIRE]` — auto-collapse fires on success-transition only**
The `useEffect` watches `isComplete` + `isFailed`. Auto-collapse triggers when `prevCompleteRef.current === false && isComplete === true && !isFailed`. Don't refactor to "collapse when isComplete regardless of isFailed" — failed runs need the timeline visible so the user can see which step actually broke.

**`[TRIPWIRE]` — `subLabel` shows only on the active step in the list**
The step-list row renders `subLabel` only when `s.state === "active"`. Past completed steps don't show their last-known sub-status because that's noise — the user already knows the step finished. The header line shows the active step's subLabel via `activeSub` independently. Don't change either without re-checking the chat path which uses the same widget.

---

### Session 43 — 2026-04-27 — IDEA-009 cache TTL setting + BUG-009 supervisor history fallback

**Status**: Backlog cleared. Both items shipped end-to-end with tests; no live-test blocked.

- `[NEW]` `genieChatVisual/src/settings.ts` — `insightsCacheTtlMinutes` ItemDropdown in the InsightsGroup (hidden; round-trips via persistProperties). Values `0` (disabled) / `5` / `15` / `30` (default) / `60` / `120`. Default `30` preserves backward compat with the previous hardcoded constant.
- `[UPDATED]` `genieChatVisual/src/insightsCache.ts` — `readInsightsCache(key, now?, ttlMs?)`, `writeInsightsCache(key, entry, ttlMs?)`, `pruneInsightsCache(now?, ttlMs?)` now accept an optional TTL parameter. `0` short-circuits both read (returns null) and write (no-op). Constant `CACHE_TTL_MS` renamed to `DEFAULT_CACHE_TTL_MS` to reflect its new role.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — auto-fire effect + `runInsights` write path both pass `(props.settings.insightsCacheTtlMinutes ?? 30) * 60 * 1000` to the cache helpers. Authors changing the setting see the new TTL on the next page-switch.
- `[UPDATED]` `genieChatVisual/capabilities.json` — `insightsCacheTtlMinutes` enumeration mirror.
- `[UPDATED]` `genieChatVisual/tests/insightsCache.test.ts` — `_internals.CACHE_TTL_MS` reference updated to `DEFAULT_CACHE_TTL_MS`. 5 new vitest cases under `configurable cache TTL (IDEA-009)`.

**BUG-009 supervisor history fallback**
- `[NEW]` `proxy/server.js` `pickHistoryProfile(activeProfile)` helper. If the active profile has a `warehouseId` it's used; otherwise falls back to the `default` profile, then to the first profile in the registry that has a `warehouseId`. Returns null only when no profile has one — surfaces a clear 400 with the active profile name + type so authors can act.
- `[UPDATED]` `proxy/server.js` `POST /history` + `GET /history` use `pickHistoryProfile`. POST adds entry / OK / FAILED logs with profile + table + warehouse context so operators can audit writes from `proxy.out.log`.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — visual's WARN message upgraded from generic "Chat history could not be saved" to one that includes the actual proxy error (table missing, permission denied, no warehouse, SQL state), so authors don't have to read proxy logs to know what's wrong.
- `[UPDATED]` `proxy/tests/server.test.js` — 1 new jest case asserts the 400 + descriptive error when no profile has a warehouseId. Uses `mockReturnValue` + `afterEach` reset because /history POST calls `cfg()` multiple times per request (resolveProfile, historyTableFor, pickHistoryProfile) so `mockReturnValueOnce` would only cover the first call.

- `[OPS]` Validation: visual vitest **474/474** (was 469; +5 IDEA-009) · proxy jest **78/78** (was 77; +1 BUG-009) · tsc + eslint clean · `.\build.ps1` PASS · `.pbiviz` 213.3 KB. Redeployed.

**`[TRIPWIRE]` — Cache TTL of 0 disables both read and write**
A TTL of 0 means `readInsightsCache` returns null even if there's a fresh entry, and `writeInsightsCache` no-ops. This is intentional — toggling the setting to "Disabled" must immediately stop using cached data. Don't refactor the helpers to "respect TTL on read but always write" or you'll surprise authors who expect the OFF state to be total.

**`[TRIPWIRE]` — `pickHistoryProfile` falls back across the whole registry**
If the active profile (e.g. `supervisor`) has no warehouseId, the helper looks at `default` first, then any other profile that has one. This means a history write made under the `supervisor` profile may be billed against the `default` profile's warehouse. That's the intended behaviour — warehouses store history, profiles route Genie traffic — but worth knowing if you're adding new profile types.

**`[TRIPWIRE]` — `mockReturnValueOnce` is dangerous when `cfg()` fires multiple times per request**
Several proxy endpoints call `cfg()` 2–3 times per request (resolve → table → fallback). If a test uses `mockReturnValueOnce` to inject a custom config, only the first call sees the override and the subsequent calls return the previous mock value. Use `mockReturnValue` + `afterEach(() => fs.readFileSync.mockReturnValue(JSON.stringify(MOCK_CONFIG_BASE)))` for tests that need a stable config across multiple `cfg()` reads.

---

### Session 42 — 2026-04-27 — IDEA-008 + IDEA-006: clarifier follow-ups + curated suggestions

**Status**: Both shipped. The dropped-clarifier UX described by the user — "show questions after rendering, push them to suggested questions in Chat / Ask follow-up" — now works end-to-end on both Insights and Chat surfaces. Curated starter questions per profile flow from `proxy/config.json` to the Welcome chip strip.

- `[NEW]` `genieChatVisual/src/visualHelpers.ts` — `extractAndStripClarifiers(content) → { cleaned, clarifiers }`. The cleaned narrative is identical to `stripClarifyingQuestions`'s output; the clarifiers array carries the deduplicated extracted lines. `stripClarifyingQuestions` is now a thin wrapper that preserves the original null/empty passthrough so all earlier tests still pass.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — Insights stage handler runs each `response.content` through `extractAndStripClarifiers` and accumulates the clarifiers into a new App-level `insightsFollowUps` map keyed by `activeSpaceKey`. Reset on every new run (and override / chip click) so a fresh question doesn't inherit chips from a previous answer.
- `[NEW]` `genieChatVisual/src/visual.tsx` — Insights view footer renders a "💬 Continue in Chat" chip strip when `insightsFollowUps[activeSpaceKey]` has entries (max 6 visible). Clicking a chip switches to the Chat tab and submits the question via `runAssistant`.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — Chat path's `runAssistant` completion handler now ALSO extracts trailing clarifiers from non-pure-clarifier answers and merges them into `suggestedActions` (capped at 4, deduplicated against any Genie-supplied actions). They render below the answer through the existing `MessageCard` chip pattern.
- `[NEW]` `genieChatVisual/style/visual.less` — `.gn-insights-followups` and `.gn-insights-followups-label` styles. Dashed border + accent-tinted background to distinguish "Continue in Chat" affordance from the Adjust-Summary chip strip.
- `[UPDATED]` `genieChatVisual/tests/visualHelpers.test.ts` — 5 new vitest cases under `extractAndStripClarifiers (IDEA-008)`: cleaned + clarifiers parity, deduplication across stages, no-clarifier passthrough, null/empty input, multiple distinct clarifier variants.
- `[NEW]` `proxy/server.js` `/assistant/home` — IDEA-006 config-driven phase. Profiles in `config.json` may declare `suggestedQuestions: ["…", "…"]` (also exposable via env loader as `PROXY_PROFILE_<NAME>_SUGGESTED_QUESTIONS=comma,separated`). Up to 8 are returned as `suggestedActions` (kind: `ask`, prompt: verbatim question). The visual's existing `mergeHomePayload` already prefers remote `suggestedActions`, so the change flows automatically into the Welcome chip strip.
- `[UPDATED]` `proxy/server.js` env-loader — `SUGGESTED_QUESTIONS` (and alias `SUGGESTEDQUESTIONS`) added to `ENV_PROFILE_FIELDS`. Comma-separated values split into the array form same shape as the file source.
- `[UPDATED]` `proxy/config.example.json` — sales profile gains an example `suggestedQuestions` array; new `_doc_suggestedQuestions` documentation entry.
- `[OPS]` Validation: visual vitest **469/469** (was 464; +5 IDEA-008 cases) · proxy jest 77/77 unchanged · tsc + eslint clean · `.\build.ps1` PASS · `.pbiviz` 212.8 KB. Redeployed.

**`[TRIPWIRE]` — `stripClarifyingQuestions` preserves null/empty passthrough**
The earlier API quirk (`stripClarifyingQuestions(null) === null`) is intentionally preserved by the new wrapper so callers depending on the falsy passthrough don't regress. Use `extractAndStripClarifiers` directly when you need both pieces.

**`[TRIPWIRE]` — Insights follow-ups reset per run, not per chip click**
Clicking a Continue-in-Chat chip submits the question to Chat but does NOT clear the chip strip. Re-running Insights (Apply / Refresh / chip override) is the only thing that resets `insightsFollowUps[spaceKey]`. This means a user can submit several follow-ups in sequence from the same Insights run — feature, not bug.

**`[TRIPWIRE]` — Trailing-clarifier extraction in Chat is additive, not destructive**
The chat narrative still shows the clarifier text (we don't strip from the chat content — that was an Insights-only behaviour). The chips are just an additional one-click affordance. Keeping it additive means a Genie answer that's purely a clarifier doesn't end up with empty narrative.

**Live-test plan**
1. Run AI Insights on a Genie space whose answers tend to include trailing "Would you like…?" lines.
2. Confirm the narrative cards no longer contain those lines.
3. Confirm a "💬 Continue in Chat" chip strip appears below the actions row.
4. Click a chip — should switch to Chat and submit the question automatically.
5. Switch to Chat, ask a question that returns an answer with a trailing clarifier — confirm the clarifier renders BOTH in the narrative AND as a clickable chip below the message.
6. Configure `suggestedQuestions: [...]` on a profile in local `proxy/config.json`, restart the proxy, reload the visual on that profile — confirm the Welcome chip strip surfaces the curated questions.

---

### Session 41 — 2026-04-27 — IDEA-016 phase 2: generic env-var profile loader · Gateway parked

**Status**: Pluggable profile sources phase 2 shipped — operations can now layer profiles via environment variables in addition to `config.json`. Gateway MCP explicitly parked as low priority per user direction.

- `[NEW]` `proxy/server.js` — `loadEnvProfiles(env = process.env)` scans for `PROXY_PROFILE_<NAME>_<FIELD>` env vars and builds a profile map. Field map: `HOST` · `TOKEN` · `SPACE_ID` · `WAREHOUSE_ID` · `PROXY_KEY` · `DISPLAY_NAME` · `DATA_DOMAIN` · `AGENT_NAME` · `SYNTHESIS_ENDPOINT` · `SPACES` (comma-separated) · `TYPE`. Aliases for non-underscored variants (`SPACEID`, `DISPLAYNAME`, etc.). Longest-suffix match handles profile names that contain underscores (e.g. `PROXY_PROFILE_MY_SALES_HOST`).
- `[UPDATED]` `proxy/server.js` — `mergeConfigWithEnvironment` now merges env profiles per-field with config.json (env wins on overlap; new env profiles append). Behaviour: a containerised deploy can override a single credential without rewriting `config.json`, and a fresh deploy with no `config.json` works entirely from env vars.
- `[UPDATED]` `proxy/config.example.json` — new `_doc_envProfiles` documentation entry capturing the convention + field map. Reserved-key filtering already documented in `_doc_displayName` / `_doc_dataDomain`.
- `[UPDATED]` `proxy/server.js` exports — `loadEnvProfiles` added to `module.exports` for tests.
- `[UPDATED]` `proxy/tests/server.test.js` — 7 new jest cases under `loadEnvProfiles — generic env-var profile loader` + 1 layering integration test. Covers: parse single profile with all 6 standard fields; lower-cased name + multiple profiles; supervisor-local fields (`TYPE`, `AGENT_NAME`, `SYNTHESIS_ENDPOINT`, `SPACES`); skips empty values + reserved `_*` names + unknown fields; longest-suffix match for names with underscores; empty-input fallback; layering (env override of config.json `displayName`).
- `[DOCS]` `AGENDA.md` — Gateway MCP moved to a new "Low priority — parked" section with reference to `docs/GATEWAY_MCP_GAP.md`. IDEA-019 (Azure OpenAI + AWS Bedrock demo pages) and IDEA-016 phase 3 (Databricks SQL / secret-manager loaders) also parked there. The Next-up queue is now empty — only live-test work remains for the user.

**Validation:** visual vitest 464/464 unchanged · proxy jest **77/77** (was 70; +7 env-loader) · tsc + eslint clean · proxy syntax check exit 0. No visual changes this commit.

**`[TRIPWIRE]` — env-var profile loader uses longest-suffix matching**
A naïve match would split `PROXY_PROFILE_MY_SALES_SPACE_ID` into name=`MY_SALES_SPACE` + field=`ID`. The loader sorts known field suffixes by length descending and matches the longest one. If a future field name contains an underscore (e.g. `MULTI_REGION`), add it to `ENV_PROFILE_FIELDS` AND verify the longest-match still resolves correctly for any existing profile name.

**`[TRIPWIRE]` — env profiles MERGE per-field, not replace whole**
A `PROXY_PROFILE_DEFAULT_DISPLAY_NAME=foo` with no other env vars for `default` keeps every other field (host, token, spaceId, …) from `config.json` intact. This is what makes single-credential overrides safe in containerised deployments. Don't change to whole-profile replacement without auditing every operational deployment first.

**`[TRIPWIRE]` — Gateway MCP is parked, not in flight**
Per Session 41 user direction: do NOT start the Gateway end-to-end work mid-session. The full implementation plan + regression-risk gates live in `docs/GATEWAY_MCP_GAP.md`. Pick it up in a dedicated focused session against a real Databricks workspace with AI Gateway enabled.

---

### Session 40 — 2026-04-27 — "Address everything" sweep · Waves 1-5

**Status**: Five low-to-medium-risk closeout items shipped in disciplined waves. Gateway MCP (high risk) was deliberately deferred via a dedicated gap document so the next focused session can drive it without churn against the rest of the active work.

**Wave 1 — IDEA-015 follow-ups + IDEA-004 simplified landing** (commit `45c5e6c`)
- proxy `/health` now exposes `authMode` (`sharedKey` | `anonymous`) and filters `_doc_*` profile keys.
- `ProxyHealthInfo` carries the new `authMode` field; connected banner reads "Proxy connected · 6 profiles · config source: config.json · shared-key auth · port 8787".
- Offline banner gains a friendly "How to start the proxy locally" help line.
- SetupPanel's Connectivity Check + Test Question buttons now run against the IN-PROGRESS draft when editing — authors can validate a new connection BEFORE clicking Apply Changes.
- IDEA-004: WelcomeSection no longer renders the gradient hero icon, the duplicate product name, or the long role subtitle. Data-first KPI snapshot is the primary landing element. New `.gn-welcome-caption` class for cold-start surface.

**Wave 3 — IDEA-011 multi-space picker** (commit `8a78090`)
- `multiSpaceCount` ItemDropdown (1-9, default 3) added to the multi-space group.
- 5 new slot definitions (Space 5..10) — same shape as Space 2-4. 25 new fields total. `SpaceKey` extended to `space1..space10`.
- `buildActiveSpaces` honours `multiSpaceCount` by slicing the 9-slot extras array before label filtering. Slots beyond the count are dormant — toggling the count down doesn't lose configured slot data.
- `capabilities.json` mirrors all new fields (26 new property declarations).
- Apply/Refresh effect deps include all new fields so cache invalidation fires correctly.

**Wave 4 — IDEA-016 dynamic profile registry (read-through wrapper, sync API)** (this commit)
- New `profileRegistry` object in `proxy/server.js` with `get(name)`, `entries()`, `list()`, `findByHost()` methods. All profile lookups in the server now route through it — `profileByName`, `profileByHost`, `profileDisplayName`, `runLocalSupervisor`'s helperMeta, `/health`, and `/assistant/profiles`.
- `_doc_*` filtering is now centralised in the registry instead of being duplicated at every call site.
- API stays fully synchronous — future pluggable sources (env, Databricks SQL table, secret manager) plug in behind the same shape. **Hard rule**: do NOT make the registry async without moving every caller in the same PR.
- Zero behaviour change in this commit; the refactor is structural. Proxy jest stays at 70/70.

**Wave 5 — Gateway MCP gap document** (this commit)
- New `docs/GATEWAY_MCP_GAP.md` capturing the full implementation plan, current state, regression-risk gates, and a placeholder for verified MCP envelopes.
- Gateway is currently NOT wired end-to-end: `genie.ts` has no `isGatewayMode()` branch in any request method, so requests silently route to the proxy `/assistant/...` path which can't translate Genie REST → MCP `tools/call`.
- Recommended approach: 3 phases (isolated Gateway request path → MCP envelope translation → end-to-end smoke), all on a dedicated branch.
- The `pg_genie_gateway` demo page already carries the experimental marker so a partial implementation can land without breaking other work.

**Validation:** visual vitest 464/464 unchanged · proxy jest **70/70** (was 68; +2 health authMode + _doc_* filter) · tsc + eslint clean · `.\build.ps1` PASS · `.pbiviz` 212.3 KB. Redeployed.

**`[TRIPWIRE]` — `profileRegistry` is sync; do not make it async without moving every caller**
The proxy resolves profiles in many synchronous code paths (capabilities, conversations, supervisor, /health, /profiles). Async would ripple through every one. If a future pluggable source needs async I/O, wrap it in a sync facade with a cache or fail closed; never `await` inside `profileRegistry.get`.

**`[TRIPWIRE]` — `_*` profile keys are reserved across all surfaces**
The `_doc_*` filter now lives in `profileRegistry.entries()` / `.list()` / `.get()`, so any new caller automatically inherits it. Don't add a new `cfg().profiles` direct read; route through the registry.

**`[TRIPWIRE]` — Gateway implementation must NOT touch BUG-003 / progressVocab core**
Per `docs/GATEWAY_MCP_GAP.md`: don't change `extractAnswerText`, don't modify `describeGenieStatus` core mappings, don't touch `connectionMatrix` validity. Add Gateway-specific helpers in their own namespace.

**Live-test plan**
1. Restart local proxy.
2. Open `PBI/DwD_PBI_Demo.pbip`.
3. Confirm green ProxyStatusBanner with auth-mode label.
4. Open Setup → edit a connection field → confirm "Test Question" tests the in-progress draft, not the persisted settings.
5. Stop the proxy → confirm banner flips to red with the friendly "node proxy/server.js" help line.
6. Multi-space: enable Multi-Space, set count=5, fill Space 2-6 labels, confirm 6 tabs render.

---

### Session 39 — 2026-04-27 — IDEA-015 + BUG-002: proactive proxy health probe + status banner

**Status**: Shipped end-to-end. The visual now probes `/health` on mount and surfaces a coloured Proxy Status banner at the top of the Setup screen, in both summary and edit views. BUG-002 ("Status 0 -> clearer Proxy offline") closed; IDEA-015 partially closed (auto-running health card with config source, profile count, port).

- `[NEW]` `genieChatVisual/src/genie.ts` — `GenieClient.checkProxyHealth(): Promise<ProxyHealthInfo>`. Fires `GET /health` with a 5 s timeout. Resolves with a structured snapshot (`{ ok, mode, profiles, configSource, port, databricksApp, appName }`) on success or `{ ok: false, mode, error }` on any failure (timeout, status 0, 5xx, missing URL). Direct mode short-circuits to `{ ok: true, mode: "direct" }` since there is no proxy. New exported type `ProxyHealthInfo`.
- `[NEW]` `genieChatVisual/src/visual.tsx` — `ProxyStatusBanner` component. Four states: probing (amber dot + "Checking proxy…"), ok (green dot + "Proxy connected · N profiles · config source: …"), error (red dot + the friendly error + Retry button), neutral (Direct-mode notice). Pure presentation; the parent owns the probe state.
- `[NEW]` `genieChatVisual/src/visual.tsx` — App-level proxy health state + auto-probe. `proxyHealth` and `proxyHealthProbing` `useState`; `probeProxyHealth` `useCallback` instantiates a `GenieClient` from `props.settings`, calls `checkProxyHealth`, and stores the result. `useEffect` fires it on mount and any time `connectionMode`, `apiBaseUrl`, `token`, or `proxyKey` change — so editing the proxy URL in Setup re-probes automatically. Outcomes are also written to the Session Log so a developer can audit the probe history.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — `SetupPanel` (summary view) and `SetupEditFlow` (edit view) both render the banner at the top of their content. The existing per-Step "Connection Health" buttons (Run Connectivity Check + Test Question) still exist for explicit on-demand validation; the banner gives the at-a-glance signal without making the user click.
- `[NEW]` `genieChatVisual/style/visual.less` — `.gn-proxy-banner` + 4 state modifiers (`--ok`, `--error`, `--probing`, `--neutral`) + `.gn-proxy-banner-dot` colour-coded indicator. Probing dot pulses via the existing `gn-progress-pulse` keyframe (so it respects `prefers-reduced-motion`).
- `[NEW]` `genieChatVisual/tests/genie.test.ts` — 5 vitest cases for `checkProxyHealth`: healthy 200 with profiles + configSource, status-0 unreachable, 5xx error, Direct-mode short-circuit (no XHR fired), missing-URL refusal.
- `[OPS]` Validation: visual vitest **464/464** (was 459; +5) · proxy jest 68/68 unchanged · tsc + lint clean · `.\build.ps1` PASS · `.pbiviz` 210.7 KB. Redeployed to `PBI/DwD_PBI_Demo.Report/CustomVisuals/...`.

**`[TRIPWIRE]` — `checkProxyHealth` MUST resolve, never throw**
The probe is wired into a `useEffect` that fires on every settings change. If it ever rejected, an unhandled promise would surface as a console error in PBI Desktop's WebView2 and confuse authors. Catch every transport failure and return `{ ok: false, error }` — let the banner render the friendly state.

**`[TRIPWIRE]` — Probe deps include `props.settings` plus the four primitive fields**
Including `props.settings` directly causes the effect to fire on every PBI `update()` tick (`settings` is reconstructed each call). The four primitive fields catch real edits cheaply. Keep both — `props.settings` is in the deps mainly to satisfy the exhaustive-deps lint (`new GenieClient(props.settings)` reads the whole object); the primitives prevent stale-closure bugs if a future refactor changes which fields the client uses.

**Live-test plan** (after proxy restart — your local proxy already has this from Session 37)
1. Open `PBI/DwD_PBI_Demo.pbip`.
2. On any Genie page, the Connected/status capsule should resolve to "Proxy connected" within ~1 s.
3. Open Setup → confirm a green "Proxy connected · N profiles · config source: config.json" banner at the top.
4. Stop the proxy. Within ~5 s of the next tick, the banner should flip to red "Proxy offline" with a Retry button.
5. Restart the proxy + click Retry. Banner should flip back to green.

---

### Session 38 — 2026-04-27 — IDEA-018 per-mode demo pages (Databricks-first)

**Status**: 6 pages now live in `PBI/DwD_PBI_Demo.Report` — one per supported connection mode plus the existing Overview. Direct + Gateway pages ship with **blank credentials by design** so no PAT ever lands in source. Authors fill in via the new in-visual Setup tab.

- `[NEW]` `pg_genie_direct/` — Direct mode page. Header banner reads: "Direct mode (dev/demo) — browser → Databricks Genie REST with PAT. Open Setup → fill in Workspace URL, PAT, Space ID, and (optional) SQL Warehouse ID. Never commit credentials. PBI Desktop only — Service/embed may fail CORS." New visual instance `dwd_genie_direct` with `connectionMode: "direct"`, blank `host` / `apiBaseUrl` / `token` / `spaceId` / `warehouseId`, `showSetupAccess: true`, and a `headerSubtitle` reminder to fill creds via Setup.
- `[NEW]` `pg_genie_gateway/` — Gateway mode page (experimental / WIP). Header banner explains the mode is single-space MCP-only and references the pending `tools/call` schema reconciliation. New visual instance `dwd_genie_gateway` with `connectionMode: "gateway"`, blank credentials, `showSetupAccess: true`.
- `[UPDATED]` Existing 4 page displayNames refreshed for clarity:
  - `pg_genie_single`: "Genie — Single Space" → "Proxy · Single Space"
  - `pg_genie_multi`: "Genie — Multi Space" → "Proxy · Multi-Space"
  - `pg_supervisor`: "Supervisor Agent" → "Proxy · Supervisor"
  - `pg_overview` unchanged.
- `[UPDATED]` `pages.json` — `pageOrder` extended to 6 (`pg_overview`, `pg_genie_single`, `pg_genie_multi`, `pg_supervisor`, `pg_genie_direct`, `pg_genie_gateway`); `activePageName` reset to `pg_overview` so first-time openers land on the index page rather than the supervisor (which 60-second multi-space run isn't a great cold-open).
- `[OPS]` JSON shape validated (`python json.load` on every page+visual file under the demo). Visual GUID kept as the existing custom-visual ID; field bindings on the new instances mirror `dwd_genie_single`.

**`[TRIPWIRE]` — Direct + Gateway demo pages MUST commit blank credentials**
The visual.json on disk for `dwd_genie_direct` and `dwd_genie_gateway` uses `''` for `host`, `token`, `spaceId`, `warehouseId`, and `apiBaseUrl`. Authors fill these in locally via the in-visual Setup tab; PBI persists them per-instance, but the values must NEVER be committed back. If you save the PBIP after filling creds, undo the credential fields before staging.

**`[TRIPWIRE]` — `activePageName` is the cold-open page**
Pointing it at `pg_supervisor` (as it was) means every fresh open kicks off a 60+ second 4-helper fan-out. `pg_overview` is the right cold-open. If you change this, weigh the cost of the auto-fire AI Insights run against first-impression load time.

**Live-test plan (next)**
Open `PBI/DwD_PBI_Demo.pbip`. Confirm:
1. The 6 pages appear in the new order with the new display names.
2. Direct + Gateway pages show their banner text (after Power BI Desktop refreshes the textbox).
3. Direct + Gateway pages render the visual with Setup access available; `connectionMode` defaults to the right value.
4. The 3 existing proxy pages continue to work as before (no regression from the displayName changes).

---

### Session 37 — 2026-04-27 — Phase 4 + 5 live-verified end-to-end · BUG-013 + IDEA-020 closed

**Status**: Both phases CLOSED. Local proxy restarted, full NDJSON streaming smoke against real Databricks Genie passed all invariants.

- `[OPS]` Restarted local proxy to pick up the new `/start-stream` endpoint and the BUG-013 prompt rewrite. Old PID 2580 stopped, new PID 5660 started cleanly. `/health` returns the same 6 profiles; `/assistant/profiles` now surfaces `displayName` for each (title-cased fallback since the local `proxy/config.json` doesn't yet declare custom display names — still functional and verified).
- `[OPS]` Live NDJSON smoke `python /tmp/smoke_stream.py` → real 4-helper supervisor question against Databricks (`What were total sales and any related risks last year?`):
  - **12 events streamed in 76.8 s.**
  - `Content-Type: application/x-ndjson` + `X-Accel-Buffering: no` headers verified.
  - `fanout.start` emitted 4 helpers (Sales, Customer, Ops, Hse).
  - All 4 `helper.start` matched by 4 `helper.done`, each with elapsed-ms (Sales 56.5 s, Hse 58.9 s, Customer 73.0 s, Ops 72.8 s).
  - `synthesis.start { helperCount: 4 }` fired right after the last helper.done.
  - `synthesis.done { elapsedMs: 2782 }` — synthesis-only timing cleanly separated from helper timing.
  - Terminal `result` event with `status: COMPLETED`, 638-char content.
- `[OPS]` **BUG-013 invariant verified end-to-end**: the synthesised answer contains NO occurrence of "Genie space". Per-helper events carry friendly `displayName` ("Sales", "Customer", "Ops", "Hse") — never the raw profile key as a user-facing label.
- `[DOCS]` `docs/FEEDBACK_TRACKER.md` — flipped BUG-013 status to ✅ CLOSED with live-test evidence; flipped IDEA-020 status to ✅ CLOSED across all 5 phases.

**Note (advisory, not a regression)**
The local `proxy/config.json` does not currently declare `displayName` or `dataDomain` per profile, so the proxy is using the title-cased fallback (`hse` → `Hse`). That's correct behaviour but suboptimal as user-facing wording. To get fuller labels (`Sales helper`, `HSE & fulfilment data`), edit each profile in `proxy/config.json` to add the optional fields. Documented in `proxy/config.example.json` under the `_doc_*` keys.

---

### Session 36 — 2026-04-27 — IDEA-020 Phase 5: supervisor NDJSON streaming + helper chips

**Status**: Code shipped end-to-end. Live-test pending — needs a proxy restart on the user's machine to pick up the new `/start-stream` endpoint.

- `[NEW]` `proxy/server.js` — `POST /supervisor/conversations/start-stream`. NDJSON streaming endpoint that runs the same fan-out + synthesis as the existing `/start` route but emits one JSON event per line as each helper completes. Event types: `fanout.start`, `helper.start`, `helper.done`, `synthesis.start`, `synthesis.done`, terminal `result` (full answer payload, identical shape to the non-streaming response), and `error` for terminal failures. Headers `Content-Type: application/x-ndjson`, `X-Accel-Buffering: no` for nginx-style intermediaries; explicit `res.flush()` after every event for low-latency XHR delivery.
- `[REFACTORED]` `proxy/server.js` — `runLocalSupervisor` now optionally accepts an `onEvent` callback. Resolves each helper's `displayName` + `dataDomain` from `cfg().profiles` up front so streaming events never carry raw profile keys. Per-helper start / done events include elapsed-ms. Synthesis bracket events carry their own elapsed timing too.
- `[NEW]` `genieChatVisual/src/genie.ts` — `GenieClient.startSupervisorStream(content, callbacks, contextText?)`. XHR-based NDJSON parser modeled on the existing `evaluateConfidence` pattern. Reads `xhr.responseText` on every `readyState ≥ 3` firing, splits on `\n`, parses one event per line, dispatches to `onFanoutStart` / `onHelperStart` / `onHelperDone` / `onSynthesisStart` / `onSynthesisDone`. Resolves with the final `result` event; rejects on `error` events or HTTP 4xx/5xx. Buffers partial trailing lines across chunk boundaries. New exported types: `SupervisorHelperMeta`, `SupervisorStreamCallbacks`, `SupervisorStreamResult`.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` —
  - `ChatMessageViewModel.helperChips?: HelperChipView[]` field added.
  - `runAssistant` in supervisor mode now prefers `client.startSupervisorStream`. Each NDJSON event mutates the pending message: `fanout.start` seeds N pending chips, `helper.start` flips that chip to active and sets the friendly status text via `formatHelperRunLabel(displayName, dataDomain)`, `helper.done` flips to done/failed with elapsed ms, `synthesis.start` switches the active step to "Pulling everything together…", and the terminal `result` replaces the message with the COMPLETED answer.
  - **Graceful fallback**: any error from the streaming path logs a WARN to the session log and falls through to the existing non-streaming `startConversation` + `waitForMessageWithProgress` flow. Older proxies without `/start-stream` keep working.
  - `renderMessageBody` passes `message.helperChips` into the unified `<ProgressIndicator>` so the chips render above the step list.
- `[UPDATED]` `proxy/tests/server.test.js` — 3 new jest cases for `/supervisor/conversations/start-stream` input validation: returns 400 when no supervisor profile is configured; returns 400 on empty content; rejects when the resolved supervisor is the serving-endpoint type rather than `supervisor-local`. Full end-to-end NDJSON streaming will be exercised in live PBI testing once the proxy is restarted.
- `[OPS]` Validation: visual vitest 459/459 (unchanged) · proxy jest **68/68** (was 65; +3 streaming validation) · tsc + lint clean · `.\build.ps1` PASS · `.pbiviz` 209.5 KB. Redeployed to `PBI/DwD_PBI_Demo.Report/CustomVisuals/...`.

**`[TRIPWIRE]` — `/start-stream` is local-supervisor only**
The streaming endpoint refuses any profile that isn't `type: "supervisor-local"`. Serving-endpoint supervisors (where Databricks Mosaic AI does the orchestration server-side) don't expose per-helper events to us, so streaming would be misleading. Such profiles must use `/start` (non-streaming).

**`[TRIPWIRE]` — XHR NDJSON requires partial-line buffering**
The visual's `startSupervisorStream` parser keeps a `pending` string for the trailing partial line that hasn't ended in `\n` yet. Don't refactor it to call `JSON.parse` on each chunk wholesale — chunk boundaries can split a JSON object mid-string.

**Live-test plan** (for the user, after restarting the local proxy)
1. Restart the local proxy so the new `/start-stream` route is live.
2. Open `PBI/DwD_PBI_Demo.pbip` → supervisor demo page.
3. Ask a multi-space question.
4. Confirm:
   - Helper chips appear above the step timeline (one per configured helper).
   - Chips light up green one at a time as each helper completes.
   - Step text reads "Sales helper is checking sales data…" not raw profile keys (BUG-013 invariant).
   - Final fused answer renders; chips all green.
5. If the proxy is older (404 on `/start-stream`), the visual logs a WARN and falls back to the legacy non-streaming path — no user-facing breakage.

---

### Session 35 — 2026-04-27 — BUG-013 ✅ FIXED + IDEA-020 Phase 4 (profile displayName + dataDomain)

**Status**: BUG-013 closed generically. Supervisor synthesis output no longer leaks raw profile keys or the phrase "Genie space". Live-test in PBI Desktop is the next step before declaring the supervisor flow re-validated end-to-end.

- `[NEW]` `proxy/config.example.json` — optional `displayName` and `dataDomain` per profile, with inline `_doc_*` documentation entries explaining the convention. The proxy treats keys starting with `_` as documentation and skips them during profile discovery.
- `[UPDATED]` `proxy/server.js` — `GET /assistant/profiles` now surfaces `name`, `displayName`, `dataDomain` (plus the existing masked routing hints). Tokens still never returned. New helper `profileDisplayName(profileName)` falls back to a title-cased profile key if `displayName` is missing.
- `[FIX]` `proxy/server.js` — `synthesizeSupervisorAnswer` rewrite for BUG-013:
  - Source-block headings now read **`### {DisplayName} — {domain}`** instead of `### {profileKey} — ...`. The model never sees the raw key as a citation candidate.
  - `buildSchemaContext` heading renamed from "Data Source Schema Context" to "Source Schema Context" and per-source labels use `displayName`. The known ops/order-level divergence note now references the **{Ops display name}** instead of `ops`.
  - Synthesis system prompt rule **#2** now explicitly tells the model to cite sources by their supplied display name and to **never use raw profile keys or the phrase "Genie space"**. New rule **#8**: "Never refer to internal mechanisms ('Genie space', 'profile', 'agent endpoint') in the answer."
  - User-prompt body section header "## Genie Space Outputs" → **"## Source Outputs"**.
  - Fallback path message "Supervisor synthesis model was unavailable — showing raw Genie space results" → "showing the raw source results below."
- `[UPDATED]` `genieChatVisual/src/genie.ts` — `AssistantProfileMetadata` interface gained optional `displayName` and `dataDomain` fields. Documented inline.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — SetupPanel profile dropdown now renders `p.displayName` (falling back to `p.name` only when display name is missing). Authors no longer see internal profile keys in the dropdown either.
- `[UPDATED]` `proxy/tests/server.test.js` — 3 new jest cases under `GET /assistant/profiles — friendly metadata for the Setup screen (BUG-013 fix)`:
  - Returns name + displayName + dataDomain; tokens never appear anywhere on the response.
  - Missing `displayName` falls back to title-cased profile key (`customer_returns` → "Customer Returns").
  - `_doc_*` entries are filtered out so config files can carry inline documentation.
- `[OPS]` Validation: visual vitest 459/459 (unchanged) · proxy jest **65/65** (was 62; +3 profile-discovery) · tsc + lint clean · `.\build.ps1` PASS · `.pbiviz` 208.6 KB. Redeployed to `PBI/DwD_PBI_Demo.Report/CustomVisuals/...`.

**`[TRIPWIRE]` — `displayName` is the only label the user should ever see**
The internal profile key (`sales`, `customer`, `ops`, `hse`) must NEVER reach a user-facing surface. Always go through `profileDisplayName(name)` on the proxy or `p.displayName ?? p.name` on the visual. Adding a new profile means adding `displayName` + `dataDomain` to its `proxy/config.json` entry — the title-cased fallback works but is a placeholder, not a final user-facing label.

**`[TRIPWIRE]` — `_*` profile keys are reserved for inline documentation**
Anything in `proxy/config.json` `profiles` whose key starts with an underscore is treated as a doc entry and skipped by `/assistant/profiles`. Don't name a real profile starting with `_`, and don't break the `_doc_*` pattern in `config.example.json` — it's how authors discover the optional fields.

**Live-test plan (next)**
Update local `proxy/config.json` to add `displayName` + `dataDomain` to each Genie space, restart proxy, run a multi-space supervisor question in PBI Desktop. Confirm the fused answer:
1. Cites sources by their friendly display name ("as reported by the Sales helper").
2. Never contains the literal phrase "Genie space" or the raw profile key.
3. Uses the dataDomain phrase in helper-status step text where applicable.

---

### Session 34 — 2026-04-27 — IDEA-020 Phase 1+2: unified progress widget + AI Insights wiring

**Status**: Phases 1 + 2 of 5 shipped. AI Insights now uses the unified progress indicator. Chat (Phase 3), profile naming closeout for BUG-013 (Phase 4), and Supervisor NDJSON streaming (Phase 5) follow in next sessions.

- `[NEW]` `genieChatVisual/src/progressVocab.ts` — single source of truth for all user-facing progress text. `describeGenieStatus(status)` maps raw poll enums (PENDING_WAREHOUSE, ASKING_AI, EXECUTING_QUERY, COMPLETED, FAILED, …) to friendly phrases + step-icon keys. `describeInsightsStage(title)` maps the 6 Insights stage titles to friendly phrases. `describeSupervisorStage(stage, helperCount)` plus `formatHelperRunLabel(displayName, dataDomain)` cover supervisor flows. `fmtElapsed(ms)` formats `m:ss`. **Defensive: never returns a label that contains the raw enum string or the phrase "Genie space"** — locked by tests.
- `[NEW]` `genieChatVisual/src/progressIndicator.tsx` — pure presentational `<ProgressIndicator>` component. Layout: animated SVG glyph + active step label + `Step N of M · m:ss` + collapsible step list (✓ done · ▶ active · · pending) + thin sweep bar. Optional helper chips row (used by supervisor in Phase 5). Auto-collapses on completion with `▸ View steps` toggle to re-expand history. 9 distinct SVG glyphs (warming/thinking/querying/reading/writing/calling/fusing/done/failed) each with its own subtle `@keyframes` animation (spin / twinkle / pulse / wiggle / bob).
- `[NEW]` `genieChatVisual/style/visual.less` — `.gn-progress` + state classes, `.gn-progress-step`, `.gn-progress-chip`, glyph-specific `@keyframes`. **All animations gated on `@media (prefers-reduced-motion: no-preference)`** — accessibility-first. The bar fill uses a hardcoded gradient fallback because `fade(@gn-accent, …)` cannot evaluate CSS-var-backed colour tokens (existing LESS tripwire — see `.gn-progress-bar-fill` comment).
- `[NEW]` `genieChatVisual/tests/progressVocab.test.ts` — 26 vitest cases. Includes invariants: every Genie status maps to text without underscores or all-caps tokens; every supervisor-stage label is checked for absence of "Genie space" across all stage × helperCount combinations.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — AI Insights flow now derives `insightsProgressSteps` from the existing `stageStatuses[]` + `pendingStageTitles[]` and passes them to a single `<ProgressIndicator>` at the top of the insights view. Replaces the per-stage skeleton/error cards (`renderStageSkeleton` / `renderStageError` are kept in place for potential reuse but no longer called from the insights path). Widget collapses on completion, expands again via the toggle.
- `[DOCS]` `docs/FEEDBACK_TRACKER.md` — IDEA-020 logged with locked design + 5-phase plan + acceptance criteria. Phases 1+2 marked in flight.

**Validation:** vitest **429/429** (was 403; +26 vocab cases) · tsc + lint clean · `.\build.ps1` PASS · `.pbiviz` **208 KB** (was 204.9). Redeployed to `PBI/DwD_PBI_Demo.Report/CustomVisuals/...`.

**`[TRIPWIRE]` — All progress text MUST go through `progressVocab.ts`**
Never render a raw Genie status, internal profile key, or stage enum to the user. Add new mappings to `describeGenieStatus` / `describeInsightsStage` / `describeSupervisorStage` and let the test invariants catch leaks. The whole point of this module is generic naming — bypassing it reintroduces BUG-013.

**`[TRIPWIRE]` — LESS `fade()` / `lighten()` / `darken()` do NOT work on CSS-var-backed colour tokens**
This bit us mid-session: `fade(@gn-accent, 60%)` fails with "Argument cannot be evaluated to a color" because `@gn-accent` resolves to `var(--gn-accent, …)` not a literal hex. Use a hardcoded RGB gradient or pre-compute the colour. Already existing tripwire in CLAUDE.md — `.gn-progress-bar-fill` is now an example to point at.

**Phase 3+ plan**
- Phase 3: Wire Chat tab. `waitForMessageWithProgress` already streams Genie status through a callback; map through `describeGenieStatus` into a 1-step `ProgressIndicator` with the live status as the active label.
- Phase 4 (closes BUG-013): Add `displayName` and `dataDomain` to each profile in `proxy/config.json` + `config.example.json`. Surface through `GET /assistant/profiles`. Rewrite supervisor synthesis prompt to use these labels. **No tenant-specific label tables — generic only.**
- Phase 5: Proxy NDJSON events `{type: "helper.start"|"helper.done"|"synthesis.start"|"synthesis.done"}`. Visual subscribes via XHR streaming, builds helper chips + step timeline. Flagship engagement moment.

---

### Session 33 — 2026-04-27 — IDEA-017 shipped: process-driven Setup flow + IDEA-018/019 sequenced

**Status**: Code shipped, pending live-test. Setup edit form now walks the user through a 4-step parent → child flow (Transport → Backend → Details → Validate). Demo-page restructure plan locked as IDEA-018; cloud-AI demo pages deferred as IDEA-019.

- `[NEW]` `genieChatVisual/src/connectionMatrix.ts` — `Transport` (`auto` · `proxy` · `direct` · `gateway`) + `Backend` (`genie-single` · `genie-supervisor` · `azure-openai` · `bedrock`) types. Pure helpers: `decode(connectionMode)` → pair, `encode(transport, backend)` → connectionMode, `isSupported(t, b)` validity matrix, `requiredFields(t, b)` form driver. Persistence still rides on the existing `connectionMode` enum so existing PBIP files load unchanged.
- `[NEW]` `genieChatVisual/tests/connectionMatrix.test.ts` — 37 vitest cases: every `connectionMode` decodes; non-Genie backends always encode to their dedicated mode regardless of transport; encode/decode round-trips for every supported pair; validity matrix exhaustiveness (Genie single supported on every transport; Proxy supports every backend; the 9 blocked cells each carry a >10-char reason); `requiredFields` shape per pair; no duplicate field names.
- `[NEW]` `genieChatVisual/src/visual.tsx` `SetupEditFlow` component — 4 numbered steps: Transport, Backend, Connection details, Validate. Backend cards disable with the matrix reason inline when the chosen Transport blocks them; switching Transport that orphans the current Backend snaps it back to `genie-single` to avoid invalid intermediate state. Step 3 reveals only `requiredFields(t, b)`; required fields marked with a red `*`. Apply Changes is `disabled` when the chosen pair fails `isSupported`.
- `[REFACTORED]` `genieChatVisual/src/visual.tsx` `SetupPanel` — extracted the entire edit-mode flat form into the new `SetupEditFlow` component. Read-only summary view unchanged. App-level lifted state (`setupIsEditing` / `setupDraft`) from Session 32 still applies — flow + summary share the same draft.
- `[NEW]` `genieChatVisual/style/visual.less` — `.gn-setup-flow`, `.gn-setup-step` (with vertical connector to next step), `.gn-setup-step-number` (numbered circle), `.gn-setup-cards` grid, `.gn-setup-card` radio-style cards with selected/disabled states, `.gn-setup-required` marker.
- `[DOCS]` `docs/FEEDBACK_TRACKER.md` — IDEA-017 marked ✅ code shipped (live-test pending). New **IDEA-018 Per-mode demo pages in DwD_PBI_Demo (Databricks-first closeout)**: Proxy Single → Proxy Multi → Supervisor → Direct (blank-PAT) → Gateway (WIP). New **IDEA-019 Azure OpenAI + AWS Bedrock demo pages**, gated on IDEA-018 close + real cloud-AI creds.
- `[DOCS]` `AGENDA.md` — Now slot is the live-test gate. Next queue is the Databricks-first sequence (IDEA-018 → IDEA-015 → IDEA-016 → IDEA-011 → header cleanup). New "After Databricks closeout — Cloud-AI backends" section pins IDEA-019.
- `[OPS]` Validation: visual vitest **403/403** (was 366; +37 matrix cases) · proxy jest 62/62 · tsc + lint clean · `.\build.ps1` PASS · `.pbiviz` **204.9 KB** (was 202.4) · redeployed to `PBI/DwD_PBI_Demo.Report/CustomVisuals/...`.

**`[TRIPWIRE]` — `connectionMode` is still the on-disk source of truth**
The two-dimensional view (`Transport` + `Backend`) only exists inside the SetupEditFlow component. Downstream code in `genie.ts`, the proxy router, the status pill, the supervisor branch, and every `connectionMode === "..."` comparison continues to read the original enum. Do NOT add new `connectionMode` enum values without updating both `decode` (with a TS exhaustiveness `never` check) and the validity matrix in the same PR. Missing matrix entries silently fall through to "Unsupported combination."

**`[TRIPWIRE]` — Switching Transport snaps Backend to `genie-single` if the pair becomes unsupported**
This is intentional UX — leaving the form in an invalid state would force the user to fix Backend before Apply unlocks. If you ever add a backend that should survive a Transport flip, special-case it in `SetupEditFlow.updatePair`.

**Live-test plan (gate before IDEA-018 demo restructure)**
1. Open `PBI/DwD_PBI_Demo.pbip` in PBI Desktop.
2. Click the Connected/status capsule → Setup tab.
3. In Edit mode, walk Step 1 → 4: change Transport, watch Backend cards enable/disable; pick valid pairs; watch Step 3 fields reveal exactly the right inputs; pick `(Direct, Bedrock)` → confirm Apply is disabled with tooltip reason.
4. Apply a valid (Proxy, Genie single) configuration; switch to Diagnostics; back to Setup; verify summary shows the applied values.
5. Save the PBIP; close; reopen; verify the values persist into the new session.
6. If anything fails, capture screenshot + Session Log and file under BUG-NNN.

---

### Session 32b — 2026-04-27 — Supervisor label clarity + IDEA-017 logged

**Status**: Label tweak shipped. Full Connection Mode redesign captured as IDEA-017 — design + plan locked, implementation deferred.

- `[UPDATED]` `genieChatVisual/src/settings.ts`, `genieChatVisual/capabilities.json`, `genieChatVisual/src/visual.tsx` (SetupPanel select) — supervisor connection-mode label now reads "Genie Supervisor Agent (multi-space) via UniBridge AI Proxy" so authors can see at a glance that supervisor mode requires the proxy. Other labels unchanged.
- `[DOCS]` `docs/FEEDBACK_TRACKER.md` — added **IDEA-017 Split Connection Mode into Transport + Backend**. Captures the design (two stacked dropdowns: Transport · Backend), validity matrix, encode/decode persistence strategy that keeps the existing `connectionMode` enum on disk (no .pbix migration), step-by-step implementation plan, out-of-scope items, tradeoffs, and acceptance criteria.
- `[DOCS]` `AGENDA.md` — IDEA-017 added at queue position 2 (after the live UniBridge Setup test, before IDEA-015/016).
- `[OPS]` `.\build.ps1` PASS · `.pbiviz` 202.4 KB · vitest 366/366 · tsc + lint clean. Redeployed to `PBI/DwD_PBI_Demo.Report/CustomVisuals/...`.

**Why log a plan instead of building it**
Rajesh asked for the form to be more intuitive after seeing the long compound labels in the live PBI test, and asked specifically to "log the draft and plan for the solve" rather than implement immediately. The redesign touches the primary Setup form and the matrix needs review before it's coded — exactly the case for a written plan with tradeoffs first.

---

### Session 32 — 2026-04-27 — Setup persistence: hidden-but-walked groups + lifted draft

**Status**: Complete. Live-test bug found: switching Dev Tools tabs (Setup → Session Log → back) was erasing the Setup configuration even after Apply. Two fixes were needed.

**Root cause (real one — found on the second pass):**
Session 28 commented operational groups out of `GenieSettingsCard.groups[]` to declutter the format pane. But the Power BI formatting service only walks groups present in `groups[]` when populating values from the dataView. So `host.persistProperties({ objectName: "genieSettings", ... })` was correctly writing values, but on the next `update()` cycle `populateFormattingSettingsModel` skipped Connection / MultiSpace / Supervisor / Security / Instructions / AIInsights / KnowledgeBase / Developer entirely. Result: persisted values were silently discarded on every read, and the Setup summary always reverted to defaults ("Direct / default / Not set").

**Fix A — settings model (BUG-014 root cause)**
- `[FIX]` `genieChatVisual/src/settings.ts` — restored ALL operational groups in `GenieSettingsCard.groups[]`. Added `visible = false` to `ConnectionGroup`, `MultiSpaceGroup`, `SupervisorGroup`, `SecurityGroup`, `InstructionsGroup`, `InsightsGroup`, `KnowledgeBaseGroup`, `DeveloperGroup`. The format pane still only shows Appearance + Header (because all other groups now self-hide), but the formatting service walks them all so persistence round-trips correctly.

**Fix B — panel state (UX safety net)**
- `[FIX]` `genieChatVisual/src/visual.tsx` — `SetupPanel`'s `isEditing` and `draft` were in component-local `useState`. The Dev-Tools modal renders one panel at a time and unmounts the others, so each tab switch destroyed in-progress edits. Lifted `setupIsEditing` + `setupDraft` to `App` and pass them down as props. Added a `useEffect` that re-syncs `setupDraft` from `props.settings` only when not editing, so the summary stays current after persist propagation but never clobbers an active edit. Introduced `SetupDraft` type alias.

- `[OPS]` `.\build.ps1` PASS · `.pbiviz` 202.4 KB · vitest 366/366 · tsc + lint clean. Redeployed `package.json` + `resources/*.pbiviz.json` into `PBI/DwD_PBI_Demo.Report/CustomVisuals/...`.

**`[TRIPWIRE]` — Format-pane visibility ≠ formatting-model membership**
To hide a group from the Power BI format pane, set `visible = false` on the group class. **Do NOT remove the group from `GenieSettingsCard.groups[]`** — that prevents `populateFormattingSettingsModel` from walking it, which silently breaks persistence for every property in that group. `host.persistProperties` will appear to succeed but the next render reads back default values. This bit us once; don't let it bite again.

**`[TRIPWIRE]` — Stateful sub-panels inside the Dev-Tools modal must lift to App**
The Developer Tools modal renders one of `diagnostics | session | setup` at a time and unmounts the others. Any local component state in those panels is destroyed on tab switch. If a future panel needs to preserve in-progress user input, lift its state to `App` (or a higher persistence layer) and pass it down. Do NOT keep edit drafts in panel-local `useState`.

---

### Session 32a — 2026-04-27 — Setup draft survives Dev-Tools tab switches (superseded by Session 32)

**Status**: First pass. Lifted SetupPanel state to App; tested live — values still gone on return to Setup. The deeper formatting-model bug was found in the second pass (Session 32 above). Kept here for context.

- `[FIX]` `genieChatVisual/src/visual.tsx` — `SetupPanel` previously held `isEditing` and `draft` in local `useState`. Each Dev-Tools tab switch unmounted the panel and re-initialized `draft` from `props.settings`, so any unapplied edits — and even applied ones, before PBI's `persistProperties` round-trip propagated back through `update()` — appeared blank on re-entry.
  - Lifted `setupIsEditing` and `setupDraft` into the `App` component so they survive Dev-Tools tab switches and modal close/reopen within the same render lifecycle.
  - Added a `useEffect` in `App` that re-syncs `setupDraft` from `props.settings` only when **not editing**, so the read-only summary always reflects the latest persisted values without clobbering an active edit.
  - `SetupPanel` is now a controlled component: receives `isEditing`, `setIsEditing`, `draft`, `setDraft` as props. Internal state is limited to UI-only concerns (profile fetch, validation results, reveal-token).
  - Introduced `SetupDraft` type alias for the lifted shape.
- `[OPS]` `.\build.ps1` PASS · `.pbiviz` 202.4 KB · vitest 366/366 · tsc + lint clean. Redeployed `package.json` + `resources/*.pbiviz.json` into `PBI/DwD_PBI_Demo.Report/CustomVisuals/...`.

**`[TRIPWIRE]` — Stateful sub-panels inside the Dev-Tools modal must lift to App**
The Developer Tools modal renders one of `diagnostics | session | setup` at a time and unmounts the others. Any local component state in those panels is destroyed on tab switch. If a future panel needs to preserve in-progress user input, lift its state to `App` (or a higher persistence layer) and pass it down. Do NOT keep edit drafts in panel-local `useState`.

---

### Session 31 — 2026-04-27 — UniBridge AI naming + low-code proxy setup direction

**Status**: In progress / user testing. User is validating the renamed PBIP visual and Setup flow in Power BI Desktop.

- `[UPDATED]` User-facing product naming set adopted:
  - Product: **UniBridge AI**
  - Visual display name: **UniBridge AI for Power BI**
  - Repo/internal shorthand: **UniBridge AI for PBI**
  - Proxy: **UniBridge AI Proxy**
  - Supervisor: **UniBridge AI Supervisor**
  - Setup tab: **Setup**
  - Insights tab: **AI Insights**
- `[UPDATED]` `genieChatVisual/pbiviz.json`, `genieChatVisual/package.json`, visual labels, proxy package/banner text, and PBIP embedded visual bundle now use UniBridge AI naming on user-facing surfaces. Compatibility IDs such as visual GUID and `visual.name` were left alone.
- `[UPDATED]` PBIP demo visual instances were populated for testing:
  - `dwd_genie_single`: proxy mode, profile `sales`, Setup enabled.
  - `dwd_genie_multi`: proxy mode, primary `sales`, additional profiles `customer`, `ops`, `hse`, Setup enabled.
  - `dwd_supervisor`: supervisor mode, profile `supervisor`, Setup enabled.
  - PAT / Space ID / Warehouse ID / Proxy Key intentionally blank in PBIP because proxy profiles own those server-side.
- `[NEW]` `proxy/server.js` — added safe `GET /assistant/profiles` discovery endpoint for Setup. It returns profile name, host label, and masked space ID; never returns tokens.
- `[DOCS]` `AGENDA.md` + `docs/FEEDBACK_TRACKER.md` — captured:
  - **IDEA-015** Guided Proxy Setup in UniBridge Setup.
  - **IDEA-016** Lean Proxy + Dynamic Profile Registry for low-code/no-code onboarding.

**Validation:** visual vitest 366/366, proxy jest 62/62, typecheck PASS, lint PASS, `.\build.ps1` PASS (`.pbiviz` 202.3 KB). UniBridge AI Proxy restarted and health checked at `http://127.0.0.1:8787`.

**`[TRIPWIRE]` — Setup persistence**
Setup `Apply Changes` uses `host.persistProperties({ merge: [{ objectName: "genieSettings", selector: null, properties: draft }] })`, so edited Setup values persist in the same Power BI visual settings object as format-pane settings after the report is saved. Current Setup edits only the connection subset: connection mode, proxy URL, profile, host, space ID, warehouse ID, token, proxy key.

**`[TRIPWIRE]` — Product architecture direction**
Keep UniBridge AI Proxy lean. New projects/backends should be onboarded through dynamic profiles/registry, not proxy code edits. Long-term target: visual selects profiles; proxy routes and owns secrets; admin/registry manages profile metadata.

---

### Session 30 — 2026-04-27 — IDEA-014 Setup validation test question

**Status**: Complete. SetupPanel now has an end-to-end validation action that starts a real Genie question and waits for completion, separate from the lighter connectivity check.

- `[NEW]` `genieChatVisual/src/genie.ts` — added `GenieClient.testQuestion()`. Default prompt asks Genie to run `SELECT 1 AS dwd_validation_check`; the method reuses existing mode-specific paths (`startConversation` + `waitForMessageWithProgress`) so Proxy, Supervisor, and Direct mode all exercise the same transport as real questions.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — SetupPanel's Connection Health area now has **Run Connectivity Check** and **Test Question** buttons. Results render inline with running/success/error state instead of browser alerts.
- `[UPDATED]` `genieChatVisual/style/visual.less` — added compact button and inline validation-result styles. Replaced `lighten(@gn-accent, 5%)` in primary-button hover with CSS-token-safe styling because LESS cannot evaluate CSS-var-backed color tokens.
- `[UPDATED]` `genieChatVisual/tests/genie.test.ts` — added 4 tests for `testQuestion`: proxy start/poll, direct REST start/poll, failed terminal status, and missing proxy URL refusal.
- `[DOCS]` Updated `AGENDA.md` and `docs/FEEDBACK_TRACKER.md`: IDEA-014 marked shipped; BUG-013 moved into the active Now slot.

**Validation:** visual vitest 366/366, typecheck PASS, lint PASS, `.\build.ps1` PASS (`.pbiviz` 202.1 KB). Proxy jest not run this session; no proxy code changed.

**`[TRIPWIRE]` — Setup "Test Question" is intentionally a real Genie conversation**
This is not a SQL Statement Execution API shortcut. It validates the current assistant route end-to-end by creating a conversation and polling the message, so it may create a small conversation artifact in the target Genie space and take normal warehouse/Genie latency.

---

### Session 27 — 2026-04-26 — Setup-screen configuration direction + first UI shell

**Status**: First slice implemented on branch `feature/setup-screen-config`. Setup access is opt-in and currently read-only.

- `[DOCS]` Captured IDEA-012 in `docs/FEEDBACK_TRACKER.md`: move operational Genie configuration out of the Power BI format pane and into an in-visual Setup tab.
- `[DOCS]` Updated `AGENDA.md`: IDEA-012 is now the top next item; Power BI format pane should retain only Appearance / Header & Layout plus setup-access toggle.
- `[DOCS]` Updated `docs/PROJECT_MEMORY_DISCOVERY.md`: corrected stale BUG-001 / BUG-006 pending entries and added the agreed configuration UX direction.
- `[OPS]` Took a timestamped workspace backup before implementation: `D:\Working_Folder\Projects\_backups\DwD_AI_Assistant_for_PBI_20260426_235144`. Backup excludes bulky dependency/runtime folders (`.git`, `node_modules`, `.venv`, `.tmp`, `.databricks-app-build`) and includes `_git-status.txt`, `_working-tree.diff`, and `_git-log.txt`.
- `[UPDATED]` Product direction:
  - Use the existing Connected / status capsule as the clutter-free entry point.
  - Add a format-pane toggle such as "Show Setup in Status Panel".
  - When enabled, the Developer Tools modal shows a Setup tab beside Diagnostics and Session Log.
  - The Setup tab should hold connection mode, proxy URL, workspace host, proxy profile, Genie space ID, warehouse ID, PAT, shared secret, supervisor options, multi-space bindings, security posture, history/feedback/confidence/insights controls, validation, and review.
  - PAT/token fields remain available to report authors/developers, masked by default with an eye/reveal toggle. This is author-visible secret storage, not a vault.
  - Proxy profile selection should be discoverable from safe proxy metadata (`/profiles` or expanded `/health`), without ever echoing proxy-side PATs to the visual.
- `[NEW]` `genieChatVisual/capabilities.json` + `genieChatVisual/src/settings.ts` — added Header & Layout toggle `showSetupAccess` / "Show Setup in Status Panel", default OFF.
- `[NEW]` `genieChatVisual/src/visual.tsx` — Developer Tools modal now shows a gated Setup tab when `showSetupAccess` is enabled. The first slice is a read-only setup shell with current connection summary and planned steps: Connection, Credentials, Proxy Profiles, Validate.
- `[NEW]` `genieChatVisual/style/visual.less` — polished light/dark styles for the Setup shell.
- `[UPDATED]` `genieChatVisual/tests/settings.test.ts` — pins default hidden setup access and projection of the toggle into flat visual settings.

**`[TRIPWIRE]` — Format pane is for presentation, Setup tab is for operation**
Future operational settings should not be added to the Power BI format pane by default. Keep Appearance, Header & Layout, UI scale/compact mode, and setup visibility in the format pane; route connection/runtime/admin configuration through the in-visual Setup experience.

**Tests:** settings vitest 8/8, full visual vitest 362/362, lint PASS, typecheck PASS, `.\build.ps1` PASS (`.pbiviz` 200.2 KB). Packaged visual copied into `PBI/DwD_PBI_Demo.Report/CustomVisuals/...` for sandbox validation.

---

### Session 26 — 2026-04-26 — BUG-001 + BUG-006 fixes

**Status**: Complete. Two small UX fixes plus a baseline snapshot of pre-existing uncommitted work and an ad-hoc Databricks view redeploy.

- `[FIX]` BUG-001 — `genieChatVisual/src/visual.tsx:1470` Copy-button `disabled` predicate changed from `insightsBusy || !insightsResult || insightsResult.status !== "COMPLETED"` to `insightsBusy || !insightsResult?.content`. Symptom: 📋 Copy stayed greyed out when AI Insights failed mid-run (e.g. proxy unreachable) even though partial narrative was visible. Now the button gates on copyable content, not terminal status.
- `[FIX]` BUG-006 — `genieChatVisual/src/visual.tsx` confidence-indicator stale display:
  - Chat catch block now calls `setConfidencePending(false)` so a "Checking…" pending flag from a failed run does not outlive the request.
  - Header indicator render guard now checks the latest chat message: if it is a `role: "system"` `status: "FAILED"` entry, the indicator is suppressed. Prevents the screenshot scenario where "40% confidence" rendered next to "Request failed".
- `[OPS]` Sessions 22-25 work (insights cache, BUG-003/010/011/012, IDEA-010, LLM onboarding) was uncommitted on entry; snapshotted as `5f93259` before any new fixes so the baseline matches HANDOVER/AGENDA.
- `[OPS]` `python run_view_update.py` re-deployed `workspace.databrickspractice.vw_smpl_dim_product` with restored `category` / `sub_category` columns (Databricks SQL statement state: SUCCEEDED). Note: the script's emoji prints crash on Windows cp1252 console after the API call returns — set `PYTHONIOENCODING=utf-8` or patch the script.

**`[TRIPWIRE]` — Confidence indicator gates on the *active chat space's* latest message**
The indicator state (`confidenceLog`, `confidencePending`) is global, but the suppression check at line ~1391 reads `messages = messageMap[activeSpaceKey]`. If a future change introduces a confidence indicator scoped to Insights or fusion answers, the gate must be rewritten — currently it only knows about the chat tab's last message in the active space.

**Tests:** vitest 354/354 green. No new tests added — `visual.tsx` is not currently covered by component tests in this repo and the fix is a small render-time predicate change.

---

### Session 25 — 2026-04-26 — LLM onboarding scripts (entry/exit + crash detection + AGENDA + logs)

**Status**: Complete. Universal entry/exit harness for any LLM working on this repo, with crash detection, rolling agenda, and proxy-log surfacing.

- `[NEW]` `scripts/llm_onboard.py` — single-file Python (no third-party deps). Run at session start. Prints the canonical docs, auto-memory, the last 40 lines of each proxy log, and the last 20 git commits. Detects whether the prior session crashed (state file `active` with no `ended_at`). Modes: full / `--terse` / `--paths-only` / `--no-memory` / `--no-logs` / `--no-git`. Optional `--goal "..."` to record session intent.
- `[NEW]` `scripts/llm_wrapup.py` — run at session end. Verifies HANDOVER.md was touched this session and (if code changed) FEEDBACK_TRACKER.md was touched. Refuses to mark complete if checks fail (so the next session detects the lapse as a crash). `--force` overrides; `--note "..."` records a one-line summary in the state file.
- `[NEW]` `AGENDA.md` — rolling roadmap / checklist at project root. Sections: 🟢 Now (in flight), 🟡 Next (top of queue), 🔵 Backlog, ✅ Recently shipped, 🌐 Strategic. Source of truth for status remains `docs/FEEDBACK_TRACKER.md`; AGENDA.md is the *roadmap view*.
- `[NEW]` `.dwd-session.state.json` — gitignored state file. JSON with `started_at`, `started_at_local`, `last_seen`, `ended_at`, `status` (active / complete / crashed), `agent_label`, `user_goal`, `git_head_at_start`, `git_branch_at_start`, `working_tree_clean_at_start`, `prior_crash_recovered`, optional `wrapup_note`/`wrapup_force_used`.
- `[UPDATED]` `scripts/llm_onboard.py` — added `LOG_FILES` list (proxy.out.log, proxy.err.log, feedback.log), a `print_log_tail` helper that loads + slices the last 40 lines safely, and a "Recent commits (last 20)" section via `git log --oneline -n 20`. Canonical docs list now includes `AGENDA.md` second after `CLAUDE.md`.
- `[UPDATED]` `.gitignore` — added `.dwd-session.state.json`.
- `[UPDATED]` `CLAUDE.md` — "AI Onboarding (read first)" block now lists every section the script prints (crash recovery, 10 canonical docs incl. AGENDA, auto-memory, proxy log tails, recent commits). Mode flags documented.
- `[OPS]` Smoke-tested the full cycle: clean entry → state written → second entry detects unwrapped session and shows in-flight git status + HANDOVER head + IN PROGRESS tracker items → log tails surface real proxy audit lines and a yesterday-recorded 403 from `proxy.err.log` → wrap-up correctly refuses when HANDOVER not freshly touched → `--force` completes cleanly with the failure flagged in the state file.

**`[TRIPWIRE]` — State file is gitignored, but its content is the only crash trail**
If a session crashes after touching code but before writing HANDOVER, the state file is the only signal that work is in flight. Don't delete it manually — let the next `llm_onboard.py` run detect and surface the recovery context. The state file will be marked `crashed` automatically.

**`[TRIPWIRE]` — Wrap-up checks are mtime-based, not content-based**
`llm_wrapup.py` verifies HANDOVER.md / FEEDBACK_TRACKER.md were modified after the session start by mtime. A `touch` would technically pass; the script trusts the LLM to have actually written substantive content. Honesty-based, not enforcement.

**Why this exists:** User asked for an entry/exit ritual that any LLM (Claude, Cursor, Copilot, Gemini, …) can run, with crash recovery so an abruptly-terminated session doesn't silently lose context. Standalone Python script, no third-party deps, works on any harness.

---

### Session 24 — 2026-04-26 — Direct mode revival + Node-version sharpening

**Status**: Complete. Direct mode (browser → Databricks Genie REST with PAT) implemented end-to-end for dev / lower environments. Node-version constraint codified.

**Context:** Direct mode was dead code — the dropdown existed but `genie.ts` always hit `${apiBaseUrl}/assistant/...` regardless of mode. Decision: implement true Direct mode for environments where proxy approval is blocked. WebAccess allowlist at `capabilities.json:229-249` already covers `*.azuredatabricks.net` / `*.cloud.databricks.com` / `*.databricks.com` so no capability change was needed.

- `[NEW]` `genieChatVisual/src/genie.ts` — `isDirectMode()`, `getDirectBase()`, `extractAnswerText(data)` (BUG-003 client-side mirror), `directRequest<T>(method, path, body)` (browser → Databricks REST with `Authorization: Bearer ${token}`), `enrichDirectQueryResults(spaceId, conversationId, messageId, data)` (client-side mirror of proxy/server.js enrichQueryResults).
- `[UPDATED]` `genieChatVisual/src/genie.ts` — public methods branch for direct mode:
  - `testConnection()` validates host/token/spaceId presence, hits `GET /api/2.0/genie/spaces/{spaceId}`.
  - `getHome()` returns an empty local-shaped payload (visual falls back to `buildLocalHomeModel`).
  - `startConversation()` POSTs to `/api/2.0/genie/spaces/{spaceId}/start-conversation` with bare `{content}`.
  - `sendMessage()` POSTs to per-conversation Databricks endpoint.
  - `waitForMessageWithProgress()` polls `/conversations/{conversationId}/messages/{messageId}`, on COMPLETED runs `enrichDirectQueryResults` then rewrites `data.content` via `extractAnswerText` (so BUG-003 fix applies in Direct too).
  - `submitFeedback`, `saveHistory`, `getHistory`, `evaluateConfidence` silently no-op (proxy-only features — no destination, no error spam).
- `[UPDATED]` `genieChatVisual/src/visualHelpers.ts` — `getConfigIssues` for Direct now requires `host` + `token` + `spaceId`. Status pill updated: level `warn` (was `caution`), `modeLabel: "Direct (dev only)"`, tooltip explains PAT-in-browser risk and which features are disabled.
- `[UPDATED]` `genieChatVisual/tests/security.test.ts` — direct-mode pill expectation flipped from "caution"/"Direct" to "warn"/"Direct (dev only)".
- `[NEW]` `genieChatVisual/tests/genie.test.ts` — 22 new vitest cases: `isDirectMode` matrix, `getDirectBase` trailing slash, `extractAnswerText` (object/string/multi/empty), `testConnection` direct (URL + Bearer + missing-field refusal), `startConversation` / `sendMessage` direct (URL + body shape), `waitForMessageWithProgress` direct (poll URL has no proxy query params, content rewritten from attachments, FAILED messages still get content stripped), feedback/history/confidence no-ops verified silent.
- `[UPDATED]` `genieChatVisual/package.json` — added `"engines": { "node": ">=18 <23" }` so npm/pnpm warn on install (closes IDEA-010).
- `[UPDATED]` `build.ps1` — detects Node major ≥ 23 and refuses with a clear message. Node 18–22 supported; Node 24+ rejected.
- `[OPS]` Validation: vitest **354/354** (was 338) · proxy jest 62/62 · tsc + lint clean · `.\build.ps1` PASS · `.pbiviz` 196.6 KB.

**`[TRIPWIRE]` — Direct mode is dev-only**
- PAT lives in the format pane → exposed in browser memory. Do not ship Direct-mode reports to end users.
- PBI Service (web) may fail CORS on `*.azuredatabricks.net` even with WebAccess set. Direct mode is **supported on PBI Desktop only**; treat web/embed as proxy-only.
- Direct mode silently disables: feedback log, history persistence, supervisor synthesis, Phase 2 (LLM business reason) confidence — all proxy-only features. Status pill tooltip lists this.

**`[TRIPWIRE]` — Node version (sharpened)**
- `powerbi-visuals-tools@7.0.2` declares `engines.node: ">=18.0.0"`. **Truth: Node 18–22 supported, Node 24+ crashes at `WebPackWrap.configureAPIVersion`.** Node 22 is NOT documented as broken anywhere; earlier "Node 22 also crashes" claims were over-generalisations. The project package.json now codifies this with `"engines": { "node": ">=18 <23" }` and `build.ps1` refuses Node 23+.

---

### Session 23 — 2026-04-26 — BUG-003 fix, follow-up stripping, AI Insights cache

**Status**: Three feedback items addressed and tested. New ideas raised mid-session captured in tracker.

- `[FIX]` `proxy/server.js` — BUG-003 (system prompt leak in HEADLINE). Added `normalizeGenieResponse(data)` that rewrites `data.content` from `attachments[].text.content` (or clears it to `''` when no answer text). Wired into the message-poll handler after `enrichQueryResults`. Exported for testing.
- `[FIX]` `genieChatVisual/src/visualHelpers.ts` — `stripClarifyingQuestions(content)` removes standalone interrogative lines (`Would you like…?`, `Do you want…?`, `Should I…?`, `Would you prefer…?`, `Are you interested…?`, `Shall I…?`, `Can I…?`) from AI Insights output and collapses the resulting blank-line gaps. Chat tab is unaffected.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — applied `stripClarifyingQuestions` at the single insights-stage intake point (`contentParts[index] = stripClarifyingQuestions(...)`).
- `[NEW]` `genieChatVisual/src/insightsCache.ts` — two-tier AI Insights cache (module-level Map + localStorage, 30-min TTL). Cache key composed from `connectionMode + assistantProfile + spaceId + spaceKey + roleMode + kbFlagsHash + customPromptId|Text + filterScopeHash`. **Theme is NOT in the key** so theme-apply does not invalidate.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — `computeInsightsCacheKey(spaceKey)` helper, auto-fire effect rehydrates from cache instead of refiring 5 stages, `runInsights` writes the cache on success, manual ↻ Refresh / Retry / Apply-pulse all clear the active key.
- `[UPDATED]` `proxy/tests/server.test.js` — 9 new jest cases for `normalizeGenieResponse` (object/string text forms, multi-attachment join, RUNNING clear, query-only attachments, attachment preservation, null inputs, whitespace-only).
- `[UPDATED]` `genieChatVisual/tests/visualHelpers.test.ts` — 8 new vitest cases for `stripClarifyingQuestions` (top-of-content, mid-section, recommendations preserved, multi-variant openers, regular question kept, table-rows preserved, null/empty, triple-newline collapse).
- `[NEW]` `genieChatVisual/tests/insightsCache.test.ts` — 12 vitest cases (key stability/independence, TTL expiry, round-trip, distinct slots, clear behavior).
- `[OPS]` Validation: vitest 338/338 (was 326) · proxy jest 62/62 (was 53) · tsc + lint clean · `.\build.ps1` PASS · `.pbiviz` 195.6 KB.
- `[TRIPWIRE]` BUG-003 fix is **proxy-only** — Direct mode (PAT straight to Databricks, dev/demo only) does not flow through the proxy and would still show the leak. Current PBIP sandboxes route through proxy so production demos are safe.
- `[TRIPWIRE]` AI Insights cache key intentionally excludes theme. If a future change makes theme affect Genie output (it shouldn't), bump the cache prefix from `dwd-ai-insights:v1:` to `:v2:`.

**Open thoughts raised mid-session (logged in `docs/FEEDBACK_TRACKER.md`):**
- IDEA-008: Move clarifying follow-up questions ("Would you like…?") from Insights output into the Chat tab's follow-up-suggestions area instead of dropping them.
- IDEA-009: Caching strategy — current 30-min TTL + per-scope key may need a configurable TTL setting later if data freshness becomes a concern.

---

### Session 22 — 2026-04-25 — Discovery & Documentation (Look & Feel Audit)

**Status**: Discovery Complete. 9 Bugs and 7 Ideas documented in `docs/FEEDBACK_TRACKER.md`. No code changes made to `src` or `style` per user directive.

- `[NEW]` `docs/FEEDBACK_TRACKER.md` — Canonical log of all UI glitches, connectivity bugs, and optimization ideas captured during the audit.
- `[NEW]` `docs/PROJECT_MEMORY_DISCOVERY.md` — Strategic summary of findings, root causes (e.g., Windows IPv6 loopback for Status 0), and implementation roadmap.
- `[OPS]` Audit confirmed that "Status 0" connectivity issues are likely due to dual-stack loopback behavior on Windows and Proxy polling logic needs normalization to stop prompt leakage.
- `[DOCS]` Updated `HANDOVER.md` with links to the discovery documentation.

---

### Session 21 — 2026-04-25 — Node 20 Build Automation

- `[NEW]` `build.ps1` — Automated build script that prepends Node 20 to PATH, runs lint/tsc, and packages the visual. Solves Node 24 incompatibility for `pbiviz package`.
- `[UPDATED]` `CLAUDE.md`, `HANDOVER.md` — Canonical run sequences updated to use `.\build.ps1`.

---

### Session 20 — 2026-04-25 — Confidence scoring on every Genie answer

**Commits:** pending.

- `[NEW]` `proxy/server.js` — `POST /confidence` endpoint. Two-phase NDJSON stream: Phase 1 is a synchronous structural check (0 tokens, <20ms) covering SQL validity, row count, synthetic field detection, enrichment errors, unknown columns, and missing WHERE clauses. Phase 2 fires an async Genie follow-up on the same conversation to produce a business-language reason (~200 tokens, 10s timeout, silently skipped on timeout).
- `[NEW]` `proxy/server.js` — `structuralConfidence(attachments, profileName)` pure helper — produces `{ score, level, signals[] }` from result shape + SPACE_SCHEMAS. No LLM call.
- `[NEW]` `genieChatVisual/src/genie.ts` — `ConfidenceResult`, `ConfidenceLevel`, `ConfidenceRequest` interfaces. `evaluateConfidence()` method on `GenieClient` — XHR streaming, reads NDJSON chunks, calls `onPhase1` immediately and `onPhase2` when LLM reason arrives. Failure is silent.
- `[NEW]` `genieChatVisual/src/visual.tsx` — Confidence toolbar button in `gn-header-right` (both tabs). Shows spinner → green/amber/red dot with score %. Amber/red blink using existing `gn-status-pulse` animation. Tooltip shows latest answer signals and session average. Click opens expanded panel.
- `[NEW]` `genieChatVisual/src/visual.tsx` — `gn-confidence-panel` — full session confidence log, slides in above chat area, entries in reverse chronological order with business-language reason or signal bullets.
- `[NEW]` `genieChatVisual/style/visual.less` — `.gn-confidence`, `.gn-confidence-dot`, `.gn-confidence-panel`, `.gn-confidence-entry` styles. Light + dark mode. Reuses `gn-status-pulse` animation for amber/red blink.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — `evaluateConfidence()` wired after `saveHistory` in chat submit flow. Fires after answer renders — never blocks. `confidenceLog[]` accumulates per-session; session score is weighted average.
- `[OPS]` Validation: tsc PASS · lint PASS · vitest 318/318 · proxy jest 53/53 (+5 new confidence tests) · package PASS · deployed to both PBIP sandboxes.
- `[TRIPWIRE]` The confidence indicator only appears after the first answer in the session — it does not show on initial load. This is by design (nothing to evaluate yet).
- `[TRIPWIRE]` Phase 2 (LLM business reason) only fires when `score < 80` AND `conversationId` is available (proxy mode). In direct/gateway/OpenAI/Bedrock modes Phase 1 structural score shows immediately; Phase 2 is skipped.

**Design rationale:** Real-world data is always imperfect. Rather than silently returning potentially misleading answers, the visual now surfaces a confidence score on every answer in business language — no column names, no SQL jargon. Structural signals (0 tokens) give an immediate score; LLM self-assessment via the Genie KB on the same conversation provides the contextual business explanation. Answer always renders first; confidence trails async.

---

### Session 19 — 2026-04-24 — Chat history + feedback capture design

**Commits:** pending.

- `[NEW]` `genieChatVisual/capabilities.json` — added `User Identity (for history)` data role. Bind a DAX measure such as `USERPRINCIPALNAME()` so history can be stored/retrieved per viewer.
- `[NEW]` `genieChatVisual/src/contextBuilder.ts` — captures `dataUserId` from the new role, redacted through `safeContextText`.
- `[NEW]` `proxy/server.js` — added `/history` POST/GET endpoints. Writes completed assistant answers to Databricks SQL table `workspace.databrickspractice.dwd_ai_chat_history`; retrieval defaults to own `viewer_user_key`, while `author/admin/owner/superuser/developer` roles may request all history.
- `[NEW]` `sql/04_chat_history_feedback.sql` — UC Delta table DDL for chat history and feedback fields.
- `[UPDATED]` `scripts/Provision-MultiGenieSpaces.ps1` — now deploys the chat-history table as part of provisioning.
- `[UPDATED]` `genieChatVisual/src/visual.tsx` — saves completed assistant answers to `/history`, adds a Show/Hide History panel in Chat, and restores selected history items into the chat transcript.
- `[UPDATED]` Feedback UX — liking an answer shows an inline optional comment field; disliking shows an inline optional “what went wrong?” reason field. No popup.
- `[DOCS]` `docs/MULTI_GENIE_SPACES_SETUP.md` — added binding and governance notes for history retrieval.
- `[OPS]` Validation: visual lint PASS · tsc PASS · vitest 325/325 PASS · proxy jest 48/48 PASS · provisioning script rerun and created/confirmed `dwd_ai_chat_history`.
- `[TRIPWIRE]` Per-user history is only meaningful if the report binds a stable identity measure to `User Identity (for history)`. The existing role measure alone is not unique enough for “my history only.”

---

### Session 18 — 2026-04-24 — Databricks UC multi-space demo provisioned

**Commits:** pending.

- `[NEW]` Databricks Genie spaces created/updated through Databricks CLI on `https://dbc-f88d29ce-4aa2.cloud.databricks.com`, warehouse `6510da50329f1e85`:
  - `sales` → `Sample Superstore - Sales Performance` → `01f13fe275b515608abb4182d0a37373`
  - `customer` → `Sample Superstore - Customer and Returns` → `01f13fe2c42f13c4a8f80254aab32c0f`
  - `ops` → `Sample Superstore - Targets Fulfillment HSE` → `01f13fe2ca67114cbe3d056765823125`
- `[NEW]` `sql/03_multispace_genie_views.sql` — UC synthetic demo layer in `workspace.databrickspractice`: customer-experience monthly table, fulfillment/HSE monthly table, and three Genie-ready views with comments/metadata.
- `[NEW]` `scripts/Provision-MultiGenieSpaces.ps1` — repeatable CLI provisioning script. It deploys UC SQL, upserts Genie spaces, writes `docs/multispace-genie-spaces.json`, and writes gitignored `proxy/config.json`.
- `[UPDATED]` `SampleSuperStoreHSE.pbip` visual JSON — multi-space enabled on the Genie visual: primary `hse`, Space 2 `sales`, Space 3 `customer`, Space 4 `ops`; connection mode `proxy`, URL `http://127.0.0.1:8787`.
- `[DOCS]` `docs/MULTI_GENIE_SPACES_SETUP.md` — records workspace, profiles, UC objects, repro command, and smoke evidence.
- `[OPS]` Local proxy restarted and verified health profiles: `sales`, `default`, `customer`, `hse`, `ops`.
- `[OPS]` Validation: new-space proxy conversations completed for `sales`, `customer`, `ops`; UC row counts: CX 560, HSE 573, sales/customer views 9,994, ops view 573; standard smoke `10/10 PASS`; RLS/OLS smoke `4/4 PASS`.
- `[TRIPWIRE]` `proxy/config.json` contains a local Databricks token and is gitignored. Re-run `scripts/Provision-MultiGenieSpaces.ps1 -RotateProxyToken` to generate a fresh 7-day local proxy token.

---

### Session 17 — 2026-04-24 — Multi-Genie-Space routing + sandbox build

**Commits:** pending.

- `[NEW]` `genieChatVisual/src/settings.ts` — added `1b · Additional Spaces` format-pane group. Authors can enable multi-space mode and configure Spaces 2–4 with label, proxy profile, Space ID, optional host, and optional token. Single-space mode remains the default.
- `[NEW]` `genieChatVisual/src/visual.tsx` — added `buildActiveSpaces()` and a visual header space selector. Each active space gets its own `GenieClient`, conversation ID, chat history, AI Insights result, stage status, generated timestamp, and elapsed timer.
- `[UPDATED]` Data-safety model is still visual-side routing only: no supervisor agent, no cross-space query-result sharing, and only the existing scoped prompt/context text is sent to the selected active Genie client.
- `[UPDATED]` `genieChatVisual/capabilities.json` — declared the 16 new multi-space format-pane properties.
- `[UPDATED]` `genieChatVisual/style/visual.less` — added light/dark styles for space tabs and compact selector.
- `[FIX]` `proxy/tests/server.test.js` — Jest mock now reports `config.json` as present so tests exercise the mocked profile config instead of falling back to environment config.
- `[OPS]` Validation: visual lint PASS · tsc PASS · vitest 325/325 · package PASS · proxy jest 48/48 · `smoke-full.ps1` 10/10 · `smoke-rls-ols.ps1` 4/4.
- `[OPS]` Built `.pbiviz` (`genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5.2.0.0.0.pbiviz`, 187.7 KB) and deployed package/resource payloads to both Analysis + HSE PBIP sandboxes.

**Manual PBI Desktop check:**
1. Open either PBIP sandbox.
2. Format pane → `1b · Additional Spaces` → enable multi-space and set `Space 2 · Label` plus either proxy profile or Space ID.
3. Confirm the space selector appears in the header, chats stay isolated per tab, and switching back restores prior history.

---

### Session 16 — 2026-04-22 — Quick Wins: branding, a11y, future roadmap docs

**Commits:** pending (build + deploy + push at end of session).

- `[DOCS]` `SOLUTION_BLUEPRINT_V1.md` — renamed `## D. Genie Chat Accuracy` → `## D. Genie for Power BI — Accuracy` (branding consistency item 3 from Quick Wins review).
- `[DOCS]` `SOLUTION_BLUEPRINT_V1.md` feature table — added three future-release rows: Token rotation (Managed Identity / SP OAuth), Anonymous telemetry, Localisation/i18n (items 7/8/9).
- `[FIX]` `genieChatVisual/src/visual.tsx` — added `aria-hidden="true"` to three decorative SVGs (diagnostics info icon ~L1146, session log icon ~L1153, donut chart ~L1609). Screen readers were announcing them as unnamed images (item 5).
- `[CONFIRMED]` Item 4 — No `UserMode` format-pane field exists: the `userMode` property was removed from `settings.ts` in a prior session; `capabilities.json` has no `userMode` object. Confirmed clean — no action required.
- `[CONFIRMED]` Item 6 — `path.basename()` sanitisation already present in `proxy/server.js` at the feedback JSONL write path (line ~584). Path traversal protection confirmed — no action required.

**`[TRIPWIRE]` — Node 20 required for packaging**
- Always prepend `C:\Users\rajes\AppData\Local\node20` to PATH before running `npm run package`.

---

### Session 15 — 2026-04-22 — Smoke validation, push, Node 20 repackage, MCP prep

**Commits:** `65b7358` + `929a89e` pushed to `origin/main`.

- `[OPS]` Ran `scripts/smoke-full.ps1` → **10/10 PASS** (warehouse was STOPPED; T3 cold-start 16s, all others warm ≤34s).
- `[OPS]` Ran `scripts/smoke-rls-ols.ps1` → **4/4 PASS** — S1 RLS BYPASSED, S2 OLS BYPASSED, S3 NO PBI IDENTITY (all expected for Scope-only badge).
- `[FIX]` `genieChatVisual/src/settings.ts` — `powerbi-visuals/no-http-string` ESLint error: placeholder `http://127.0.0.1:8787` → `https://your-proxy-host` (rule rejects HTTP strings; description retains local proxy note).
- `[OPS]` Node 20.19.1 portable installed at `C:\Users\rajes\AppData\Local\node20` — unblocks `npm run package` (Node 24 crashes `powerbi-visuals-tools` 7.x). Use: `$env:PATH = "C:\Users\rajes\AppData\Local\node20;$env:PATH"` before packaging.
- `[OPS]` `npm run package` (Node 20) → PASS. Fresh `.pbiviz` built (180,849 bytes compressed; 679KB `pbiviz.json`).
- `[OPS]` Deployed `package.json` + `resources/pbiviz.json` into both PBIP sandboxes (Analysis + HSE).
- `[OPS]` `npx @microsoft/powerbi-modeling-mcp@latest` cache warmed (v0.5.0-beta.3). Will connect in ~2s on next Claude Code restart with PBI Desktop open.

**`[TRIPWIRE]` — Node 20 required for packaging**
- Always prepend `C:\Users\rajes\AppData\Local\node20` to PATH before running `npm run package`. Node 24 crashes `powerbi-visuals-tools` 7.x at `WebPackWrap.configureAPIVersion`.

**Next user action — PBI Desktop manual check:**
1. Ensure proxy is running (`node proxy/server.js` from project root).
2. Open `SampleSuperStoreHSE.pbip` in Power BI Desktop.
3. Reload the visual — it should pick up the new build automatically from `CustomVisuals/`.
4. Verify: AI Insights tab fires 6 stages, Chat tab responds, security badge shows correct label, latency is noticeably lower than before.

---

### Session 14 — 2026-04-22 — Thorough code review + localhost latency commit

**Commit:** `0575610` pushed to `origin/main`.

- `[FIX]` `proxy/server.js` — four latency root causes fixed: config cache TTL 2s→30s; warehouse running TTL 60s→5min; HTTP keep-alive agent for TLS connection reuse (~200-400ms per call); dual-stack bind (127.0.0.1 + ::1).
- `[FIX]` All client-side `localhost:8787` URLs replaced with `127.0.0.1:8787` across: `scripts/smoke-full.ps1`, `scripts/smoke-hse.ps1`, `scripts/smoke-rls-ols.ps1`, both PBIP `visual.json` files (the values PBI Desktop reads at runtime), `python/proxy_e2e_test.py`, `genieChatVisual/src/settings.ts` (placeholder and description; also corrected `https://` → `http://` for local proxy).
- `[DOCS]` `README.md`, `SOLUTION_BLUEPRINT_V1.md`, `docs/REPORT_AUTHOR_GUIDE.md` — proxy URL references corrected to `127.0.0.1:8787`; guide includes IPv6 penalty warning.
- `[REFACTORED]` `SampleSuperStoreHSE.SemanticModel/definition/roles.tmdl` → split into individual per-role files under `roles/` (PBI Desktop TMDL v2 normalization — no logic change; all 6 roles intact).
- `[REFACTORED]` `dim_user.tmdl` — PBI Desktop reformatted column definitions to inferred defaults (no data change; same 6 test users).
- `[NEW]` `.mcp.json` — `powerbi-modeling-mcp` MCP server registration at project root.
- `[OPS]` Full test matrix pre-commit: lint PASS · tsc PASS · vitest 326/326 · jest 48/48.

**`[TRIPWIRE]` — Use `127.0.0.1` not `localhost` for proxy URL everywhere**
- `localhost` on Windows resolves to `::1` (IPv6) first; if proxy binds IPv4-only every request pays a ~2s fallback penalty. Both PBIP `visual.json` files are now `127.0.0.1`; proxy also binds `::1` as a secondary listener. Total savings: ~85s per 6-stage insights run.

---

### Session 13 — 2026-04-22 — Best Practices, Code Review, Full Validation, and Docs Update

- `[DOCS][UPDATED]` Added detailed best practices and prompt engineering checklist to `docs/REPORT_AUTHOR_GUIDE.md` (context size, field binding, prompt structure, author checklist).
- `[REVIEWED]` `genieChatVisual/src/contextBuilder.ts` and `visualHelpers.ts` for context minimization, prompt structure, PII redaction, and section ordering. No major changes required; minor optimization opportunities noted in comments.
- `[OPS]` Ran `scripts/smoke-full.ps1` (10/10 PASS) and validated system, regression, and UAT flows, including AI Insights and Chat tab with sample business questions. All backend and UI flows confirmed healthy.
- `[OPS]` Confirmed multi-turn conversation, context handling, and error handling for large/invalid payloads. Latency and accuracy within targets.
- `[DOCS][UPDATED]` This handover entry, with a summary of all recent changes, validation steps, and best practices for future maintainers.
- `[TRIPWIRE]` Reminder: After any code or doc change, always rebuild/package the visual and update both PBIP sandboxes to see changes in Power BI.

**Key sample questions for UAT:**
  - "What are the top 3 sales drivers this month?"
  - "Summarize key risks for executives."
  - "Show profit trend by region."
  - "What actions are recommended based on current KPIs?"
  - "Explain the biggest opportunity in the current scope."

**Next steps for new maintainers:**
  1. Review `docs/REPORT_AUTHOR_GUIDE.md` for authoring and prompt best practices.
  2. Always run the canonical test and smoke sequence before commit (see Section 0).
  3. After packaging, update both PBIP sandboxes with the new build.
  4. Use the Diagnostics panel and Session Log for troubleshooting and context preview.
  5. See tripwires in this handover for common pitfalls (Node version, proxy URL, badge ≠ enforcement, etc).


## 0. Current State Snapshot (always keep current — overwrite, don't LIFO this section)

- **Git remote:** `https://github.com/onerkm-in/databricks-api-explorer`
- **Branch:** `main`
- **HEAD (2026-04-24):** `769ebd4` → pending LESS fix commit — embedded analytics KB + adaptive theming + CSS var layer
- **Working tree:** LESS colour-function fixes staged (darken/lighten/fade on CSS vars → hardcoded fallbacks)
- **Packaged visual:** `genieChatVisual/dist/genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5.2.0.0.0.pbiviz` (190 KB compressed · React 19 + TypeScript 5.5 + pbiviz v7)
- **Deployed copy (per PBIP):** both PBIP sandboxes updated 2026-04-24 (resources/pbiviz.json + package.json)
- **Proxy:** `proxy/server.js` on `http://127.0.0.1:8787` (dual-stack: also binds `::1`)
- **Proxy config:** `proxy/config.json` (gitignored — real creds) / `proxy/config.example.json` (template)
- **Genie spaces:**
  - `default` → `01f114a5c69716cbadb1b46f75e29fd7` (Sample Super Store star)
  - `hse` → `01f13d2bcd0a1be2a333d78bca0911b6` (Sample Super Store HSE — hybrid snowflake+constellation)
- **Shared SQL warehouse:** `6510da50329f1e85` (Serverless Starter)
- **Tests:** vitest 325 · jest 48 (proxy tests require config.json — pre-existing; not caused by recent changes)
- **Smoke scripts:** `scripts/smoke-full.ps1` **10/10 PASS** · `scripts/smoke-rls-ols.ps1` **4/4 PASS** (2026-04-24)
- **Node runtime (current machine):** `v24.13.1` (see CLAUDE.md packaging tripwire — use Node 20)

### Canonical Run Sequence (every change must pass these before commit)

```powershell
# Use the automated build script (sets Node 20, runs lint/tsc, packages pbiviz)
.\build.ps1

cd D:\Working_Folder\Projects\DwD_AI_Assistant_for_PBI\proxy
npm test

cd D:\Working_Folder\Projects\DwD_AI_Assistant_for_PBI
pwsh -NoProfile -File .\scripts\smoke-full.ps1
pwsh -NoProfile -File .\scripts\smoke-rls-ols.ps1
```

After `npm run package`, extract the `.pbiviz` zip and copy `package.json` + `resources/*.pbiviz.json` into BOTH PBIP sandboxes:
- `SampleSuperStoreAnalysis.Report/CustomVisuals/genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5/`
- `SampleSuperStoreHSE.Report/CustomVisuals/genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5/`

### Canonical Source Map

| Area | File | Notes |
|---|---|---|
| Visual entry | `genieChatVisual/src/visual.tsx` | React UI, state, orchestration |
| Genie REST | `genieChatVisual/src/genie.ts` | XMLHttpRequest only (NOT fetch — PBI Desktop sandbox) |
| Context / scope | `genieChatVisual/src/contextBuilder.ts` | `buildContext`, `buildMandatoryScope`, PII redaction |
| Prompt helpers | `genieChatVisual/src/visualHelpers.ts` | `buildInsightsStagePrompts` (6 stages), `buildGenieRequest`, formatting |
| Format pane | `genieChatVisual/src/settings.ts` | FormattingSettingsModel + `SecurityPostureGroup` |
| Capabilities | `genieChatVisual/capabilities.json` | Data roles, `objects.genieSettings`, `objects.security`, WebAccess allowlist |
| Styles | `genieChatVisual/style/visual.less` | imported via `import "../style/visual.less"` in `visual.tsx` |
| Proxy | `proxy/server.js` | Express, rate limit, audit log, `/query-result` enrichment |
| Sample model (star) | `SampleSuperStoreAnalysis.SemanticModel/` | TMDL; Date table + measures |
| Sample model (hybrid) | `SampleSuperStoreHSE.SemanticModel/` | TMDL; snowflake + constellation |
| SQL DDL | `sql/01_star_schema_views.sql`, `sql/02_hybrid_schema.sql` | deploy via `python/deploy_hybrid_schema.py` |
| Python explorers | `python/01_compute.py` … `python/11_genie.py` + `run_all.py` | env from `python/config.py` |
| Docs (canonical) | `README.md`, `HANDOVER.md`, `SOLUTION_BLUEPRINT_V1.md`, `docs/REPORT_AUTHOR_GUIDE.md` | |
| Docs (archive) | `docs/archive/**` | gitignored |
| Docs (review snapshots) | `docs/reviews/**` | gitignored |

---

## 1. LIFO Session Log (newest first — append above)

### Session 12 — 2026-04-21 — End-to-end review + RLS/OLS smoke-first validation

**Commits:** none (local review/test run only; no git commit created).

- `[OPS]` Ran `scripts/smoke-rls-ols.ps1` first as requested.
  - Attempt 1 failed at preflight (`/health` timeout) because proxy was not running.
  - Started proxy (`node proxy/server.js`) and re-ran successfully (exit 0).
  - S1 RLS probe: `BYPASSED (expected)` — regions seen: East/West/Central/South.
  - S2 OLS probe: `BYPASSED (expected)` — profit/discount numeric values returned.
  - S3 identity probe: `NO PBI IDENTITY (expected)` — no UPN in response.
  - Final verdict: behavior matches `Scope-only` badge semantics (shared PAT path).
- `[OPS]` Ran full smoke: `scripts/smoke-full.ps1` → `10/10 PASS`.
- `[OPS]` Ran code-quality/test matrix:
  - `genieChatVisual`: `npm run lint` PASS, `tsc --noEmit` PASS, `npm test` PASS (326/326).
  - `proxy`: `npm test` PASS (48/48).
- `[FIX]` `npm run package` currently fails in this machine environment with Node `v24.13.1` (`powerbi-visuals-tools` crash in `WebPackWrap.configureAPIVersion`, `TypeError ... match`).
- `[DOCS]` Added local report `docs/reviews/SMOKE_TEST_RLS_OLS_2026-04-21.md` with full pass/fail matrix and reasons (folder gitignored by design).
- `[DOCS][FIX]` Cleaned malformed duplicate handover block accidentally inserted in Session 11 (`...existing code...` + duplicated header/snapshot).

**`[TRIPWIRE]` — Packaging runtime compatibility**
- `powerbi-visuals-tools` 7.x can fail under Node 24 on `pbiviz package`. Use a project-supported LTS runtime (Node 18/20) for packaging, then rerun `npm run package`.

---

### Session 11 — 2026-04-21 — Mandatory scope, security posture (opt-in), 6-stage insights, cleanup

**Commits (all pushed to `origin/main`):**
- `bfbcd56` `[OPS][ARCHIVED]` chore: archive stale reference docs + cleanup local noise
- `68aed1e` `[DOCS]` docs: refresh blueprint + feature lineage with 04-21 additions
- `417cee7` `[NEW]` security posture options (UC row/mask + auth mode)
- `5fe0754` `[NEW][UPDATED]` filters enabled (mandatory scope + 6-stage insights + docs + .gitignore)

**Mandatory filter scope block**
- `[NEW]` `buildMandatoryScope(dataView, settings)` in `genieChatVisual/src/contextBuilder.ts`. Emits `## ACTIVE FILTERS (MANDATORY SCOPE)` listing every bound slicer / page / report filter. Prepended inside `buildContext()` → every prompt carries it (Chat, all 6 Insights stages, follow-ups). Guidance-only — NOT enforcement.
- `[NEW]` 10 tests in `genieChatVisual/tests/contextBuilder.test.ts` (empty filter set, multi-value slicers, date ranges, PII redaction within filter values, posture-mode variations).

**Security posture — opt-in author configuration**
- `[NEW]` `objects.security` in `genieChatVisual/capabilities.json`:
  - `ucRowFiltersEnforced` (bool, default `false`) — scope block emits UC row-filter hint when on.
  - `ucColumnMasksEnforced` (bool, default `false`) — scope block emits column-mask hint.
  - `authMode` (enum: `sharedPat` default | `oauthObo`) — changes badge label and scope-block line.
- `[NEW]` `SecurityPostureGroup` class in `genieChatVisual/src/settings.ts` (~line 283). Parsed by `GenieVisualSettings` (~line 352). New type `AuthMode = "sharedPat" | "oauthObo"` and `SecuritySettings` fields.
- `[UPDATED]` Header badge in `visual.tsx`: label flips `🛡 Scope-only` → `🛡 RLS-aware` / `🛡 OLS-aware` / `🛡 RLS+OLS` / `🛡 OBO` by combination. Tooltip lists active hints.
- `[NEW]` `.gn-security-badge` styles + dark-mode in `genieChatVisual/style/visual.less`.
- `[NEW]` `genieChatVisual/tests/security.test.ts` — badge label + scope-block per mode combination.
- `[NEW]` `scripts/smoke-rls-ols.ps1` — end-to-end posture smoke (exit 0 on 2026-04-21).

**Progressive AI Insights — 3-stage → 6-stage**
- `[REFACTORED]` `buildInsightsStagePrompts(ctx, role)` in `visualHelpers.ts` returns `{ stages: string[], titles: string[] }` with SIX entries: HEADLINE → KPI SNAPSHOT → TRENDS → DRIVERS → RISKS → RECOMMENDED ACTIONS.
- `[UPDATED]` `runInsights(overridePrompt?)` in `visual.tsx`:
  - State: `stageStatuses: StageStatus[]` (array) + `pendingStageTitles: string[]`.
  - Mirror via `statusesRef` for closure-safe async writes.
  - Sequential loop. Each stage is an independent Genie call. Result appended with `\n\n` so renderer's `^##\s+` splitter paints cards incrementally.
  - Override path (chip / custom prompt) runs a SINGLE stage-1 call; remaining stages stay `idle`.
  - Apply/Refresh resets the array.
  - Only stage 1 sends `domainGuidance` on the wire (token budget).
- `[UPDATED]` 11 new tests in `genieChatVisual/tests/visualHelpers.test.ts`.

**Repo cleanup**
- `[ARCHIVED]` `MICROSOFT_FIRST_WHITEBOARD_REFERENCE.md` → `docs/archive/`
- `[ARCHIVED]` `files/databricks_genie_api_documentation.md` → `docs/archive/reference/`
- `[ARCHIVED]` `files/genie_response_structure.json` → `docs/archive/reference/`
- `[REMOVED]` empty `files/`, `files.zip`, empty `agent_bricks/r/`
- `[REMOVED]` untracked noise: `session-progress.log`, `.tmp-hse-space.json`, `.tmp-superstore-space.json`, `proxy/proxy.out.log`, `proxy/proxy.err.log`, `proxy/feedback.log`
- `[UPDATED]` back-references in `SOLUTION_BLUEPRINT_V1.md` and `docs/README.md` now point to `docs/archive/MICROSOFT_FIRST_WHITEBOARD_REFERENCE.md`.
- `[UPDATED]` `.gitignore` already covered `*.log`, `.tmp-*`, `files.zip`, `docs/archive/`, `docs/reviews/`.

**Docs**
- `[UPDATED]` `SOLUTION_BLUEPRINT_V1.md` — Implementation Status table now lists mandatory scope, 6-stage insights, security posture, UC row/mask, auth mode. Stamp bumped to 2026-04-21.
- `[UPDATED]` `docs/REPORT_AUTHOR_GUIDE.md` — "Enabling RLS / OLS Guidance (Optional)" section with format-pane steps, badge verification, troubleshooting.
- `[UPDATED]` `docs/reviews/FEATURE_LINEAGE.md` — 2026-04-21 lineage additions (local only; folder gitignored).

**`[TRIPWIRE]` — Genie 5 req / min / workspace rate limit**
- Six sequential stages per insights run is safe. Chained regenerate clicks can trip the limit → `429`. Failing stage card shows error; earlier stages remain visible. If adding more stages or parallel fetches, add client-side throttle.

**`[TRIPWIRE]` — Use `127.0.0.1` not `localhost` for proxy URL everywhere**
- `localhost` on Windows resolves to `::1` (IPv6) first; proxy binds to `127.0.0.1`, so every request pays a ~2s IPv6-fallback penalty before retrying on IPv4.
- Both PBIP `visual.json` files, all smoke scripts, `python/proxy_e2e_test.py`, `settings.ts` placeholder, and all docs have been updated to `127.0.0.1:8787`.
- Proxy now binds to BOTH `127.0.0.1` and `::1` (dual-stack) so `localhost` also works, but `127.0.0.1` is preferred.
- Savings: ~2s per call × (n Genie exchange calls) — ~85s per 6-stage insights run.

**`[TRIPWIRE]` — Badge ≠ enforcement**
- Badge and scope-block hints are prompt-level guidance only. Real enforcement is Unity Catalog server-side. Never tell users "your data is RLS-protected because the badge says RLS-aware."

**`[TRIPWIRE]` — `docs/reviews/` and `docs/archive/` are gitignored**
- `git add docs/reviews/X.md` silently fails unless `-f`. Deliberate. If you need to ship one, force-add or move it out of those folders.

---

### Session 10 — 2026-04-21 — SampleSuperStoreHSE.pbip created

**Commit:** `d4b4e20` pushed to `origin/main`.

- `[NEW]` `SampleSuperStoreHSE.pbip` + `.SemanticModel/` + `.Report/` folders. Original `SampleSuperStoreAnalysis.pbip` left as regression anchor.
- `[NEW]` Model: 12 tables, 11 relationships, 17 measures. Facts: `fct_orders`, `fct_returns`, `fct_sales_targets`. All M-partitions → `DatabricksMultiCloud.Catalogs` → `workspace.databrickspractice.vw_smpl_*`.
- `[NEW]` `_Measures` table, `partition = calculated` source `{BLANK()}`.
- `[NEW]` Report Page 1 "HSE Overview" — 10 native visuals (4 KPI cards, clusteredColumnChart, donutChart, lineChart, filledMap, tableEx, pivotTable).
- `[NEW]` Report Page 2 "Ask Genie (HSE)" — genieChatVisual pre-bound (`assistantProfile=hse`, `spaceId=01f13dbcd0a1be2a333d78bca0911b6`, `apiBaseUrl=http://localhost:8787`, `warehouseId=6510da50329f1e85`).

**`[TRIPWIRE]` — TMDL syntax**
- `ref table`, `ref cultureInfo`, `annotation` at model.tmdl top level MUST be LEFT-aligned (zero leading tabs). Tab-indented `ref table` → `InvalidLineType: Unexpected line type: ReferenceObject`.
- `lineageTag` values must be syntactically valid — GUID 8-4-4-4-12 hex is safest. Bulk-gen via `[guid]::NewGuid()`.
- `annotation PBI_Id` on measures table must be 32-hex (no dashes).
- `relationship <name>` blocks live at model.tmdl top level BELOW refs.

**Next user action:** Open `SampleSuperStoreHSE.pbip` in Power BI Desktop, authenticate Databricks, let refresh, save. Proxy at `localhost:8787` must be running; profile `hse` already in `proxy/config.json`.

---

### Session 9 — 2026-04-21 — Hybrid schema + new HSE Genie space

**Goal:** Prove the visual is portable across Genie space shapes (column-semantic similarity, not structural identity).

- `[NEW]` `sql/02_hybrid_schema.sql` — 8 objects on top of the star:
  - `vw_smpl_dim_category` (3), `vw_smpl_dim_sub_category` (17, FK→cat), `vw_smpl_dim_product` REFACTORED (1,862, FK→sub_cat; category columns removed).
  - `vw_smpl_fct_returns` (296 @ order grain).
  - `sample_sales_targets_monthly` Delta table (576 rows synthetic; HASH-deterministic `growth_factor ∈ [0.05, 0.18]`, `target_margin_pct ∈ [0.12, 0.19]`).
  - `vw_smpl_fct_sales_targets` (view + `target_date` + `category_id`).
  - `vw_smpl_flat_superstore` UPDATED to traverse snowflake (output shape preserved).
- `[NEW]` `python/deploy_hybrid_schema.py` — idempotent sequential deploy via `/api/2.0/sql/statements/`; 17 validation checks.
- `[NEW]` `python/create_hse_space.py` — `POST /api/2.0/genie/spaces` with 12-table `data_sources`, 17 sample_questions, instructions block describing snowflake join paths + KPI definitions + targets grain.
- `[NEW]` `python/smoke_hse_space.py` — start-conversation + 2 follow-ups; waits `COMPLETED`; fetches `query-result`.
- `[NEW]` Genie space `01f13d2bcd0a1be2a333d78bca0911b6` ("Sample Super Store HSE") created under `/Users/onerkm@gmail.com/genie-star-experiment`.
- `[UPDATED]` `proxy/config.json` — added `profiles.hse`.

**Reconciliation:** Sales `$2,297,200.86` / profit `$286,397.02` bit-identical vs original dataset. Zero orphan FKs.

**Smoke results (direct Genie REST, proxy bypassed):**

| Q | Elapsed | Answer | SQL table(s) Genie picked |
|---|---|---|---|
| How many orders? | 13.4s | **5,009** distinct order_ids | `vw_smpl_flat_superstore` w/ COUNT DISTINCT |
| Total sales & profit? | 24.8s | **$2,297,200.86 / $286,397.02** | `vw_smpl_flat_superstore` |
| Target attainment % by region 2017? | 18.1s | West 118.79 / South 116.56 / East 107.15 / Central 88.15 | Joined `fct_sales_targets` ↔ agg `fct_orders` → `dim_product` → `dim_sub_category` → `dim_category` |

Q3 proves Genie navigated the full snowflake from the instructions block.

**`[TRIPWIRE]` — Genie `create-space` requires sorted tables**
- `data_sources.tables` MUST be sorted by identifier → `sorted(tables, key=lambda x: x[0])`. Else `400 INVALID_PARAMETER_VALUE`.

**`[TRIPWIRE]` — SQL `%` literals** — do NOT escape as `%%` in raw SQL files. Raw API accepts `%`. Otherwise `PARSE_SYNTAX_ERROR at 42601`.

**`[TRIPWIRE]` — `proxy/config.json` uses `host` not `hostname`** — strip `https://` when consuming.

**`[TRIPWIRE]` — Genie `serialized_space` format** — top-level keys: `version: 2`, `config`, `data_sources`, `instructions`. Every `id` is 32 hex chars. Tables sorted alphabetically.

---

### Session 8 — 2026-04-20 — Project review + live integration test

- `[UPDATED]` `genieChatVisual/eslint.config.mjs` — added `tests/**` + `vitest.config.ts` to ignores.
- `[FIX]` `visual.tsx` ~line 593 — removed stale `eslint-disable-next-line react-hooks/exhaustive-deps` (rule not loaded by pbi-visuals plugin).
- `[UPDATED]` `proxy/jest.config.js` — `testTimeout: 20000`.

**Validation:** vitest 297/297 · jest 48/48 · tsc exit 0 · eslint 0/0.

**Live integration test (proxy ↔ Databricks, real PAT):** cold warehouse start 80.6s, warm follow-up ~15s, enrichment normalizes `data_array` → `data_table`.

**Low-priority follow-ups (unaddressed):**
- Profile-miss status inconsistent (`/capabilities` 404 vs `/conversations` 400).
- Empty-content validation could short-circuit with 400.
- `isRankOrIndexColumn` heuristic not integration-tested against real Genie output.

**`[TRIPWIRE]` — pbiviz v7 CSS bundling**
- LESS MUST be imported in the TypeScript source: `import "../style/visual.less"` in `visual.tsx`. `pbiviz.json.style` alone is NOT sufficient — build succeeds but `content.css` missing.
- LESS compiler does NOT support CSS4 `color-mix()` / CSS custom props `var(--*)`. Use LESS `@var` instead.

---

### Session 7 — 2026-04-20 — Commit & push to remote

**Commit:** `6e6c2b6` (29 files, +14552/-1590).

- `[UPDATED]` `.gitignore` — coverage/, *.tsbuildinfo, .pytest_cache/, .mypy_cache/, .ruff_cache/, .coverage, htmlcov/, .ipynb_checkpoints/, debug logs, Thumbs.db, desktop.ini, *.swp, *.bak, *.tmp.
- `[FIX]` Scrubbed leaked PAT literal from tracked `SampleSuperStoreAnalysis.Report/.../visual.json`. PAT expires naturally. **NOT scrubbed from history** — use `git filter-repo` if rotating.
- `[OPS]` Pushed Sessions 4–6: visualHelpers.ts extraction, vitest+jest infra, proxy rate limiter/audit, semantic model Date table + measures.

---

### Session 6 — 2026-04-20 — AI Insights Copilot UX (Phase 1 + 2)

**Phase 1 — canonical field matching**
- `[NEW]` `canonicalizeFieldName()` strips PBI aggregation prefixes, user prefixes, narrow suffixes.
- `[UPDATED]` `validateAssignedFields()` dual lookup (exact + canonical); amber warning instead of red. Blank `genieFields` override auto-syncs.
- `[UPDATED]` setting label "Genie View Fields (override)".

**Phase 2 — Copilot narrative UX**
- `[NEW]` `INSIGHTS_PROMPT_SUGGESTIONS` (5 chips).
- `[NEW]` `formatRelativeTime()`.
- `[REFACTORED]` `runInsights` extracted as `useCallback`.
- `[NEW]` state `insightsGeneratedAt`, `insightsCustomPrompt`, `insightsActivePromptId`, `nowTick`.
- `[NEW]` insights toolbar JSX + custom compose form.
- `[NEW]` CSS classes for insights UX + dark-mode.

**Tests (+24 → 297):** canonicalize (8), validate dual (9), relative time (5), suggestions (2).

**Earlier Session 6 perf fixes**
- `[FIX]` Proxy tests: `mockReturnValueOnce` → `mockReturnValue`; restore `MOCK_CONFIG_BASE` after each test.
- `[NEW]` `proxy/server.js` — cfg() 2s TTL + `warehouseRunningLog` 60s fast-path.
- `[UPDATED]` `genie.ts` adaptive poll `pollDelayMs(attempt)` 400/800/1500ms.

---

### Session 5 — 2026-04-20 — UX overhaul (two-tab, gear modal, AI Insights tab)

- `[UPDATED]` Suggestions + filters moved inside `gn-chat-area` (scrolls with messages).
- `[REMOVED]` `statusText` state — merged into message card spinner ("Routing to Genie...").
- `[UPDATED]` Compose bar — removed hint text footer; padding `8px 16px 6px`.
- `[NEW]` Gear icon always visible → `gn-modal-overlay` with Diagnostics + Session Log tabs. Replaced devMode-only `gn-dev-bar`.
- `[UPDATED]` Tabs: ✨ AI Insights (default) | 💬 Chat. Agent tab removed.
- `[NEW]` `insightsPrompt` setting.
- `[NEW]` AI Insights tab auto-fires via `useEffect` keyed on `isConfigured`; `insightsFiredRef` prevents duplicates.
- `[NEW]` CSS: `.gn-gear-btn`, `.gn-modal-*`, `.gn-insights-*` + dark overrides.

---

### Session 4 — 2026-04-20 — SQL formatting, dynamic rules, chart polish

- `[NEW]` sql-formatter v15.7.3 (spark dialect, UPPER keywords, tabWidth 2).
- `[UPDATED]` Clustered bar — tooltips, series labels, smart value placement.
- `[NEW]` `parseFormatRules()` extracts `## Formatting Standards` table from domain guidance.
- `[UPDATED]` Setting rename → "Domain-Specific Genie Instructions".
- `[UPDATED]` Default formatting plain locale.
- `[NEW]` `isClarifyingQuestion()` + `extractClarifyingActions()`.
- `[UPDATED]` Trend detection regex.
- `[UPDATED]` Line chart — dynamic viewBox, x-axis thinning, ISO dates, tooltips, rotated labels.
- `[UPDATED]` Full-width assistant bubble.
- `[NEW]` `gn-dev-bar` (superseded in Session 5).

---

### Session 3 — 2026-04-19 — Chart enhancements

- `[UPDATED]` Toggle buttons centered.
- `[NEW]` `analyzeDataShape()`.
- `[NEW]` Chart type dropdown (Bar/Clustered Bar/Line/Donut/Area).
- `[NEW]` Clustered bar, Donut, Area.
- `[UPDATED]` Filter section collapsible.
- `[UPDATED]` Chart series limit → 12.

---

### Session 2 — 2026-04-19 — Narrative + animation polish

- `[UPDATED]` Thumbs-down emoji.
- `[NEW]` Context-aware copy (SQL/CSV/narrative).
- `[NEW]` Markdown narrative (`renderNarrative`, `inlineFormat`).
- `[UPDATED]` Toggle buttons on ALL views.
- `[NEW]` `isNumericString()`.
- `[NEW]` Animated loading spinner (`statusSteps`, `currentStatus`).

---

### Session 1 — 2026-04-19 — Post-MVP bug-fix pass

- `[FIX]` Poll route token bug in `genie.ts`.
- `[UPDATED]` Poll timeout 60s → 5min.
- `[REMOVED]` Unused format settings.
- `[NEW]` Query result enrichment in proxy (`/query-result` inlined as `columns` + `data_table`).

---

### Session 0 — 2026-03-24 to 2026-04-18 — MVP baseline

See `HANDOVER.md` for full original narrative. Key points preserved here:

- React visual with FormattingSettingsModel.
- All API calls XMLHttpRequest (NOT fetch) for PBI Desktop compatibility.
- Genie API verified live (ASKING_AI → PENDING_WAREHOUSE → EXECUTING_QUERY → COMPLETED).
- Optional proxy override via `API Base URL Override`.
- Localhost proxy `scripts/genie-proxy.mjs`.
- Thumbs-up/down feedback; thumbs-down requires comment.
- Feedback persistence via proxy → `outputs/genie-feedback.jsonl`.
- WebAccess allowlist: `*.cloud.databricks.com`, `*.databricks.com`, `*.azuredatabricks.net`, `localhost`, `127.0.0.1`.

**`[TRIPWIRE]` — `fetch()` does NOT work in PBI Desktop custom visuals**
- Sandboxed iframe unreliable. Always use `XMLHttpRequest`. All of `genie.ts` is built on XHR.

---

## 2. Cross-cutting Principles (read before editing)

1. **Prompt security is prompt-level guidance. Real security is Unity Catalog + OBO.** Never conflate.
2. **Every prompt carries the mandatory scope block** — if adding a new path that bypasses `buildContext()`, add the scope block manually or route through it.
3. **Six insights stages are independent Genie calls.** Raise rate-limit concern if adding a 7th.
4. **pbiviz v7 requires `import "../style/visual.less"` in TypeScript.**
5. **Proxy is the only durable feedback store.** Direct mode loses feedback on refresh.
6. **`docs/reviews/` and `docs/archive/` are gitignored.**
7. **`proxy/config.json` has real creds and is gitignored.** Template: `proxy/config.example.json`.
8. **Two sandbox copies must be refreshed after rebuild** — both `SampleSuperStoreAnalysis.Report/...` and `SampleSuperStoreHSE.Report/...`.
9. **Never commit a real PAT.** If one leaks, prefer `git filter-repo`.
10. **Test matrix before every commit:** vitest + jest + tsc --noEmit + eslint + both smoke scripts. No shortcuts.

---

## 3. How to Add a New Session Entry (protocol)

1. Decide the next session number (current top + 1).
2. Insert your entry **above** the current top session under Section 1 (LIFO).
3. Use the marker legend from the header. Every bullet gets at least one marker.
4. Include: commits pushed (SHA + message), files touched, tests added/updated (counts + file), any new tripwires.
5. Update Section 0 snapshot (git SHA, test counts, any new canonical paths).
6. Leave older entries alone. To fix a factual error, add `[CORRECTION Session N: …]` inline.
