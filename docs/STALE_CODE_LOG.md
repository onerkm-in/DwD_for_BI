# Stale Code Log — Session 56 (audit-only, no edits)

> NOTE: This file is for human review during integration cleanup.
> Items here are CANDIDATES for removal — verify each before deleting.
> Do NOT remove anything that test suites reference (rename instead).

Scope: visual.tsx, setupStep5.tsx, settings.ts, contextBuilder.ts, visualHelpers.ts, visual.less, proxy/server.js. Method: cross-file grep for symbol usage, class-name usage, and dead-flag patterns. Tests/dist not consulted — items marked "Verify with grep" must be checked against `genieChatVisual/tests/` before removal.

## A. Imported but unused symbols

| File:Line | Symbol | Notes |
|---|---|---|
| visual.tsx:32 | `getKBChatHint` | 0 references in visual.tsx body. Used only in visualHelpers.ts. Safe to drop from this import. |
| visual.tsx:32 | `parseOrgRules` | 0 references in visual.tsx body. Safe to drop from this import. |
| visual.tsx:18 | `GenieClient` | Comment claims "kept for backwards-compat type hint at one call site" — grep finds 0 type usages in visual.tsx (only comment mentions on lines 508/510). Verify with grep — fix comment or drop import. |
| visualHelpers.ts:178 | `fallbackCopy` | `export const fallbackCopy = execCommandCopy;` — 0 importers in src/. Verify with grep against tests/. |
| visualHelpers.ts:118 | `getActiveFormatRules` | Counterpart to `setActiveFormatRules` (which has consumers). Getter has 0 consumers in src/. Verify with grep against tests/. |
| visualHelpers.ts:1460 | `stripClarifyingQuestions` | Comment at 1427 says questions are no longer dropped. 0 callers in src/. Verify with grep against tests/. |

## B. Dead React branches

| File:Line | What | Notes |
|---|---|---|
| setupStep5.tsx:2047 | `{(false as boolean) && (<SetupStep5Guided ... />)}` | Explicit dead branch. Comment 2044-2046 says "kept as code for future first-run wizard optionality". Removing this orphans the entire `setupStep5Guided.tsx` module. Decision: keep or delete based on product intent. |
| setupStep5.tsx:1644-1646 | `const mode: Step5Mode = "advanced"; const setMode = (_next) => {/* no-op */}; const switchMode = (next) => setMode(next);` | `mode` hard-coded; `setMode` no-op. The `display:` ternary at line 2068 always evaluates true. Once Guided is fully retired the whole `mode/Step5Mode` machinery collapses. |
| setupStep5.tsx:2023 | `void setDraftField; // reserved for future targeted setters` | Explicit "reserved for future" hint. Safe to remove unless wired up before deploy. |
| genie.ts:759-761 (out of primary scope) | `void onPhase1; void onPhase2; void payload;` | Same pattern — "future enhancement; left unwired for now". Flagged. |

## C. Settings persisted but never consumed

No outright orphan settings fields detected. Every key in `GenieVisualSettings` is read by at least one of {visual.tsx, visualHelpers.ts, themeConfig.ts, setupDraft.ts}. Items to verify:

| File:Line | Field | Notes |
|---|---|---|
| settings.ts:139-142 | `insightsHeadlineOverride / insightsTrendsOverride / insightsRisksOverride / insightsActionsOverride` | All 4 round-tripped through settings/setupDraft/setupStep5 (131 references across 7 files). Verify each is actually substituted into its corresponding stage in `buildHybridInsightsStagePrompts` — if any one of the 4 isn't read, that's a settings bug, not stale code. |
| settings.ts:233 | `lastSpaceSyncAt` | Persisted as epoch-ms. Verify it is displayed by setupStep5SectionG. Cost is near-zero if write-only. |
| settings.ts:223 | `showSetupAccess` | Defined and round-tripped; not directly grepped to a header/Setup-cog visibility consumer in visual.tsx during this pass. Verify with grep. |

## D. CSS classes defined but unreferenced

Spot-checked `.gn-*` selectors against `genieChatVisual/src/**/*.tsx`. No definitive orphan classes proven during this pass — every selector spot-checked had at least one tsx consumer (`gn-fusion-pending` v.tsx:3186, `gn-multi-pane` v.tsx:2998, `gn-route-label/-meta` v.tsx:4194/4307, `gn-history-*` v.tsx:2882-2940, `gn-snapshot-*` v.tsx:4099-4101, `gn-affinity-*` setupStep5 affinity wiring, etc.).

| File:Line (less) | Class | Notes |
|---|---|---|
| visual.less:1717 | `.gn-chart-meta` | Not seen in spot-search of visual.tsx; chart header was simplified Session 50+. Verify with grep. |

Recommendation: a focused full sweep with a one-off script (every `^\.gn-` selector vs full `src/` tree) before final cleanup. No high-confidence removals from this audit.

## E. Stale comments / TODO references to past sessions

Comments in production source still reference old Sessions despite the policy that "LIFO HANDOVER entries are never edited" — the source-comment policy is different. These are cosmetic but inflate code-archaeology cost.

| File:Line | Quote (abridged) |
|---|---|
| visual.tsx:1840, 1856, 1928, 4740, 4904 | "Session 53.X — auto-retry…", "L13 (Session 56)…", "Session 53 — normalise…", "Session 56 — pills are now ON…", "Session 56 perf hot-spot fix (sub-agent #9 A1)…" |
| visual.tsx:5322-5325 | Move-pointer comment "STRUCTURED_LIST_SECTIONS, … now live in `./rendering/contentSanitizer` (H1 split, Codex Review)." Useful immediately post-refactor; dead weight at deploy. |
| setupStep5.tsx:609, 843, 978, 1163, 1547, 1639-1647, 1651-1661, 2031-2034, 2044-2046, 2250 | Multiple "Session 53 / Session 53.AB / Session 53.X / Session 53.Y / IDEA-043 (Session 56)" framing. |
| settings.ts:132, 543 | "IDEA-043 (Session 56) — universal-stage visibility…" |
| contextBuilder.ts:45-54, 137-145, 199-203 | "Session 56 watchdog fix / principle (per user direction)…" |

Recommendation: a single pre-deploy regex sweep replacing `Session 5\d[\.A-Z]*\s*[—-]\s*` and `\(?IDEA-0\d\d\)?\s*\(?Session 5\d\)?\s*[—-]?\s*` with empty string would de-personalise comments without changing behavior. Keep functional rationale; drop session anchors.

Risk: HANDOVER.md and other docs/*.md are out of audit scope and intentionally LIFO-preserved — do not touch.

## F. Debug code / console.log statements

Visual code is clean — only 2 `console.error` calls in visual.tsx (lines 427 and 3446), both legitimate error reporting.

The proxy is the noisy module — ~30 `console.log` calls in `proxy/server.js`:

| Lines | Category | Recommendation |
|---|---|---|
| 320, 471, 479, 671, 683, 685, 698, 700, 836, 1034, 1076, 1105, 1136, 1180, 1410, 1436, 1594, 1619, 1731, 1755, 2472, 2543, 2592, 2690 | Per-request operational logs (`[space-fetch]`, `[start]`, `[send]`, `[poll]`, `[history]`, `[openai/start]`, `[bedrock/start]`, `[supervisor/...]`) | Server-ops logs — typical for an Express service. Keep, but consider funnelling through a single `audit()` helper (line 836 already does this for `[audit]`) so verbosity becomes one toggle for production. |
| 2748-2774 | Startup banner + security warning ("⚠ Security: N profile(s) using user PAT…") | Important operator output. Keep. |

No `console.debug`, `debugger`, or `// DEBUG:` markers in any audited file. No `TODO/FIXME/XXX/HACK` markers in visual.tsx, settings.ts, contextBuilder.ts, visualHelpers.ts, or proxy/server.js.

## G. Test fixtures with outdated data shapes

Out of scope for this audit (tests excluded by instruction). Two production-side hooks suggest a fixture audit is warranted:

- visualHelpers.ts:2012 `isCalendarYear` — only consumer in same file. If a test still treats it as a public formatter contract, that is real coverage. No action.
- proxy/server.js:1875 `LEGACY_DEMO_SCHEMAS` and 2194 `LEGACY_DEMO_SYNTHETIC_FIELDS` — explicitly named "legacy". Per CLAUDE.md, the `SampleSuperStoreAnalysis.Report` and `SampleSuperStoreHSE.Report` PBIPs were retired Session 50 (only `PBI/DwD_PBI_Demo.Report/` is active). If no live profile name maps to those keys, both LEGACY_DEMO_* constants and their helpers (lines ~1917-1932 and 2200-2215) can be deleted. Verify against `proxy/config.example.json`.

## H. Legacy code paths (kept for back-compat but no callers found)

| File:Line | Path | Notes |
|---|---|---|
| proxy/server.js:1875-1932 | `LEGACY_DEMO_SCHEMAS` + fallback resolver | See section G — verify against current profiles before removing. |
| proxy/server.js:2193-2215 | `LEGACY_DEMO_SYNTHETIC_FIELDS` | Same as above. |
| proxy/server.js:2651 | "Mosaic legacy output → data.output.content" branch in supervisor response normaliser | Likely still needed — Databricks Mosaic AI sometimes returns this older shape. Keep — no good way to know upstream version. |
| visualHelpers.ts:178 | `fallbackCopy` alias | See section A. Verify with grep against tests/. |
| visualHelpers.ts:118 | `getActiveFormatRules` | See section A. Verify with grep against tests/. |
| visualHelpers.ts:1460 | `stripClarifyingQuestions` | See section A. |
| Multiple sites in visual.tsx/visualHelpers.ts | `legacyMetricDirectionRules?: string` (passed through `InsightsRenderOptions`) | Bridge field for back-compat free-text metric-direction rules. Live (visual.tsx:2824, visualHelpers.ts:5258/5429/5489). Keep — PBIPs in the wild may still use it. Document in deprecation roadmap. |
| visual.tsx:18 | `GenieClient` import comment "kept for backwards-compat type hint at one call site" | The "one call site" claim is not borne out by grep. Either delete the import or fix the comment. |

## Summary — recommended cleanup order

Highest-confidence (small, safe, mechanical):
1. Drop unused imports `getKBChatHint`, `parseOrgRules` (visual.tsx:32) and `GenieClient` (visual.tsx:18 — verify the comment claim first).
2. Delete the `(false as boolean) && <SetupStep5Guided>` branch (setupStep5.tsx:2047) once product confirms Guided wizard is permanently retired. Unlocks deletion of `setupStep5Guided.tsx`, the `mode/setMode/switchMode` no-op machinery (lines 1644-1646), and the always-true `display:` ternary.
3. Drop `fallbackCopy`, `getActiveFormatRules`, `stripClarifyingQuestions` after confirming no test consumers (rename in tests if needed).
4. Sweep `Session 5\d` and `IDEA-0\d\d (Session …)` parenthetical tags from production source comments at deploy. Keep functional rationale; drop session anchors. Save the session log itself in HANDOVER.md.

Medium-confidence (needs profile-config check):
5. `LEGACY_DEMO_SCHEMAS` + `LEGACY_DEMO_SYNTHETIC_FIELDS` in proxy/server.js — delete if no live profile name matches the bundled SuperStore demo keys (per CLAUDE.md, retired Session 50).

Lower-priority (verification, not removal):
6. Confirm each of the 4 universal-stage `*Override` settings is actually substituted into its corresponding stage in `buildHybridInsightsStagePrompts`. If any is unread, it's a settings bug not stale code.

No `console.log`, `debugger`, or TODO/FIXME found in audited visual code. Proxy logs are operationally useful and should remain.
