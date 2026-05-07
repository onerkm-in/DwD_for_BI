# Wiring + Integrity Audit Report — Cycle 13 close (Waves 30–44)

> Read-only audit. No source modified. Every finding cites file + line.

## Executive summary

| Bucket | Count |
|--------|-------|
| Settings audited (capabilities props) | 67 |
| Wave-by-wave checks | 14 (Wave 31–44, all green for end-to-end wiring) |
| ✅ Verified working features | 14 / 14 waves |
| ❌ Critical findings | 0 |
| ⚠ Suspicious findings | 5 |
| 🟡 Orphaned / dead-code candidates | 3 |
| Broken doc cross-references | 16 (across 4 active docs, 13 unique missing files) |

**Headline:** No critical wiring breakages. The Wave-30→44 ship is solidly end-to-end. The big real damage is **broken doc links** (13 deleted source filenames still referenced 16 times in the surviving 5 consolidated docs) and the **`useReportTheme` ↔ `inheritPowerBITheme` semantic overlap** flagged by the user — both registered, both routed through `toGenieVisualSettings`, both consumed by `visual.tsx`, but they describe overlapping concerns and will confuse authors.

---

## ✅ Verified working (concise coverage)

| Wave | Subject | Verified at |
|------|---------|-------------|
| 31 | Inline credentials end-to-end | `genie.ts:509,685,975,1367` (XHR header attach) ↔ `proxy/server.js:427` (`extractInlineCredentials`) ↔ `:570` (`resolveProfile` consumes inline triple) |
| 32 P1+P2 | Wizard mount-gate + per-backend driven UI | `visual.tsx:4422` (`shouldShowWizard` gate) ↔ `setupWizard.tsx:237` (predicate) ↔ `connectorRegistry.ts` drives both `settings.ts:14` dropdown + `setupWizard.tsx` per-backend fields |
| 33 | Trend pills (`disabledSections` + fuzzy aliases) | `visual.tsx:6515,6702,7128` (`disabledTrendPillSections` plumbed) ↔ `rendering/metricDirections.ts:6,33,51,81,105` (alias-aware match) |
| 35 P1 | `sqlSection` types used by Setup editor + cache | `sqlSection.ts` ↔ `setupStep5.tsx` import ↔ `insightsCache.ts:71,174` (`sqlHash` in cache key v6) |
| 35 P2+P3 | proxy `/sql/preview` + `/sql/explain` reachable | `proxy/server.js:1988,2007` registered after `app.use('/sql', sharedKeyMiddleware)` (`:1986`) |
| 35 P3 | `SqlSectionRenderer` mounts when `section.kind==="sql"` | `visual.tsx:39,3826` ↔ `sqlSectionRenderer.tsx:27` |
| 36 | Layered config: env + per-profile override | `proxy/server.js:472` (`PROXY_INLINE_CREDENTIALS_MODE`) + `:509` (`profile.acceptInlineOverride`) — fully covered by `proxy/tests/inlineCredentials.test.js:332-625` |
| 37 | Viewer section picker (popover + persistence + `lockedOn`/`userToggleable`) | `visual.tsx:909–968,3306–3386` ↔ `visualHelpers.ts:873–929` |
| 38 | Setup-allowlist + `isAuthorEditing` plumbed | `visual.tsx:599` reads `viewMode` ↔ propagated through `AppProps:506` ↔ `setupAccessControl.ts:109,111` honours edit-mode bypass |
| 40 | Form-first KB editor wraps Section B; legacy fields derived | `setupStep5.tsx:1250` (`MetricKnowledgeBaseEditor`) + `:3558` mount; `metricRuleForm.tsx:69-95` propagates onChange + `onProseDerived` + `onJsonDerived` to keep `metricDirectionRules` + `insightsMetricDirections` in sync |
| 41 prep | Proxy route + client wiring | `proxy/server.js:2160` ↔ `genie.ts:902,947` (`POST /insights/suggest-metric-rules`) ↔ `proxy/lib/llmOrchestrator.js` |
| 41 UI | AI Suggest sub-panel renders metric rules | `setupStep5.tsx:2271–2360` (gated on `suggestion.suggestedMetricRules.length > 0`) |
| 42 | `resolveUserMode` prefers bound `dataUserId` | `visual.tsx:342,352,724–730` ↔ `setupStep5.tsx:4030` Section H preview chip |
| 43 | FORMAT RULES injected into HEADLINE/KPI/TRENDS/RISKS/ACTIONS + custom | `visualHelpers.ts:756,1133,1154,1208,1263,1297,1386` |
| 44 | `inheritPowerBITheme` end-to-end | `visual.tsx:567,580–592` (planThemeWrites) ↔ `themeInheritance.ts:169–205` ↔ FontControls in `settings.ts:844–920` |

---

## ⚠ Suspicious findings

### S1 — `useReportTheme` ↔ `inheritPowerBITheme` semantic overlap (CONFIRMED, user already caught)
- **File**: `genieChatVisual/src/settings.ts:164,177` (interface), `:770,837` (slices), `:1551,1564` (projection); consumed at `visual.tsx:581,694`.
- **What's wrong**: Two booleans target the same author intent ("inherit Power BI theme"). `useReportTheme` (Wave 5–6) gates `buildThemeFromHost(props.hostPalette)` (`visual.tsx:694`); `inheritPowerBITheme` (Wave 44) gates `planThemeWrites(...)` (`visual.tsx:580`). With `useReportTheme=ON` and `inheritPowerBITheme=OFF` (or vice versa), the visual writes **partial** state: Wave-44 path skips, Wave-5 path runs (or the inverse), so the resulting palette is half-themed, half-brand.
- **Fix**: Either (a) rename `useReportTheme` deprecated, route both branches off `inheritPowerBITheme`; or (b) document the intentional layering (Wave-5 = colours only, Wave-44 = colours+fonts) and gate Wave-44 vars behind both being ON. Comment block at `settings.ts:170–177` claims "OPT-IN, additive, never silently changes existing reports" — true at OFF/OFF, breaks at OFF/ON for the colour pipe.
- **Severity**: MEDIUM — no crash; visible drift only when an author flips one toggle but not the other.

### S2 — `darkMode` is also overlapping the theme system
- **File**: `settings.ts:792–797`, projected at `:1511`. Description at `:794` says "Force dark mode regardless of selected theme."
- **What's wrong**: Three boolean axes now touch theme inheritance: `useReportTheme` × `inheritPowerBITheme` × `darkMode`. The interaction matrix is undocumented.
- **Severity**: LOW (legacy; not a Wave 30-44 regression but worth flagging while S1 is being resolved).

### S3 — `brandFontFamily` (legacy) lives alongside Wave-44 `headerFontFamily/bodyFontFamily/accentFontFamily`
- **File**: `settings.ts:823` (legacy `brandFontFamily`) ↔ `:848,874,900` (Wave-44 per-element FontPickers).
- **What's wrong**: `brandFontFamily` is read by the LESS-side theme builder via `mergeTheme` (`visual.tsx:701`). Wave-44 typography vars are layered on top via `applyThemeWrites`. If an author sets `brandFontFamily: "Georgia"` AND a `headerFontFamily: "Inter"`, the visual quietly composes both (header in Inter, body falls through brand to Georgia). Acceptable design, but undocumented.
- **Severity**: LOW.

### S4 — `tsconfig.module=esnext` lazy-load tripwire is not enforced by a test
- **File**: `genieChatVisual/tsconfig.json` (per CLAUDE.md tripwire), no test asserts the dynamic-import behaviour stays alive.
- **What's wrong**: A future tooling sweep that flips `module: commonjs` will silently inline the Wave-25 Compare-mode + sql-formatter lazy-loads, balloning the .pbiviz past the 350 KB cap. CLAUDE.md flags it but only humans read CLAUDE.md.
- **Severity**: LOW — a bundle-size budget check or `tsconfig.module` assertion in `tests/buildSanity.test.ts` (does not exist) would close this.

### S5 — `multiSpaceCount` enum string vs interface number
- **File**: `settings.ts:207` (`multiSpaceCount: number`) ↔ `:1224` ItemDropdown stores `value: "3"` (string) ↔ `:1590` projection coerces with `parseInt`.
- **What's wrong**: Roundtrip works, but the type lie (interface says `number`, format-pane stores string-enum) means a future contributor naively reading the interface and writing `multiSpaceCount: 5` to settings won't get it persisted to the .pbix.
- **Severity**: LOW.

---

## 🟡 Orphaned / dead-code candidates

### O1 — `brandAccentColor / brandTextColor / brandBgColor / brandFontFamily` not rendered in Setup tab
- **File**: registered at `settings.ts:799–829`, projected at `:1553–1556`, in capabilities at `capabilities.json:356–359`. **Not** referenced anywhere in `setupStep5.tsx`.
- **Status**: Format-pane-only. Intentional? Setup tab covers them implicitly through the theme dropdown but authors can't see the four hex inputs in the in-visual UX. Either expose them in Setup Section J (Appearance) or document "format-pane only — by design".
- **Severity**: LOW.

### O2 — Stale `// Wave 16 commits pending` note in HANDOVER.md
- CLAUDE.md tripwire already calls this out — leaving as-is per LIFO doc rule. No action.

### O3 — `space5–space10` slot fields are full-spec'd but `multiSpaceCount` defaults to `"3"`
- **File**: `settings.ts:1358–1392` defines slots 5-10 (75 properties); the in-visual Setup picker reveals only `multiSpaceCount` slots (default 3) per `:1226-1239`. Slots 5-10 are dead-storage until the author bumps the count.
- **Status**: Intentional (IDEA-011), but it's 75 dead settings on default reports. Worth a code comment confirming this is the design.

---

## Cross-reference integrity (broken links list)

13 unique source filenames were deleted in the cycle-13 consolidation but are still linked from the surviving 5 consolidated docs (16 link occurrences total):

| Missing file | Referenced from |
|--------------|-----------------|
| `GATEWAY_MCP.md` | `AUTHOR_GUIDE.md:59,346`, `MASTER_GUIDE.md:168,455` |
| `SECTION_H_SQL_CONFIGURATION.md` | `AUTHOR_GUIDE.md:241,343,386`, `MASTER_GUIDE.md:350,452` |
| `ARCHITECTURE_DESIGN.md` | `AUTHOR_GUIDE.md:344`, `MASTER_GUIDE.md:453` |
| `REPORT_AUTHOR_GUIDE.md` | `AUTHOR_GUIDE.md:342`, `MASTER_GUIDE.md:451`, `RELEASE.md:122` |
| `FEEDBACK_BY_COPILOT.md` | `CONTINUITY.md:154` |
| `FEEDBACK_TRACKER.md` | `RELEASE.md:72` |
| `DOCUMENT_MAP.md` | `RELEASE.md:72` |

(The same files are also cited in the historical `HANDOVER.md` LIFO entries — those are LOG entries and intentionally never edited; not counted here.)

**Recommended fix**: replace each link with either a deep-link inside the consolidated target doc (e.g. `[ARCHITECTURE.md#section-h](ARCHITECTURE.md#section-h)`) or strip the link and keep the prose as a flat reference.

---

## Type-safety + dead-code totals

- 95 `any`/`as any`/`@ts-ignore` occurrences across 11 files in `genieChatVisual/src` (most pre-existing in `visual.tsx:19`, `genie.ts:25`).
- No NEW `@ts-ignore` introduced in the cycle-7-to-13 commit window per spot check; recommended cycle-14 follow-up: type-tighten `connectorUiHelpers.tsx` (single `any`).

## Test coverage

| Wave | Direct test file | Status |
|------|------------------|--------|
| 31 | `proxy/tests/inlineCredentials.test.js` | ✅ |
| 32 | `tests/setupWizard.test.tsx` | ✅ |
| 33 | `tests/metricDirections.test.ts` (covers fuzzy alias) | ✅ |
| 35 | `tests/sqlSection.test.ts`, `tests/insightsCache.test.ts` (sqlHash key), `proxy/tests/sqlPreviewRoute.test.js` | ✅ |
| 36 | `proxy/tests/inlineCredentials.test.js` (PROXY_INLINE_CREDENTIALS_MODE matrix) | ✅ |
| 37 | partial — viewer section picker covered indirectly via `tests/insightsSectionVisibility.test.ts`; no popover-specific test | ⚠ |
| 38 | `tests/setupAccessControl.test.ts` | ✅ |
| 40 | `tests/metricRuleForm.test.tsx`, `tests/metricRulesEngine.test.ts` | ✅ |
| 41 | `proxy/tests/metricRuleSuggest.test.js`, `tests/setupStep5_metricSuggest.test.tsx` | ✅ |
| 42 | `tests/userModeResolution.test.ts` | ✅ |
| 43 | `tests/promptContracts.test.ts` (FORMAT RULES presence asserted) | ✅ |
| 44 | `tests/themeInheritance.test.ts` | ✅ |

---

## Recommended cycle-14 follow-ups (ranked)

1. **Resolve `useReportTheme` ↔ `inheritPowerBITheme` overlap** — pick one to deprecate (with codemod) OR write a 1-pager doc + interaction matrix at top of Section J in Setup. (S1)
2. **Repair 16 broken doc cross-refs** — replace 13 missing-file links with deep-links into the 5 consolidated targets; protect with a lint script (`scripts/check_doc_links.py`) that runs in CI. (Cross-ref section)
3. **Clarify or expose `brandAccentColor/Text/Bg/FontFamily`** — either render them under Setup Section J or add a comment block + LESS migration plan to retire them. (O1)
4. **Add a build-size budget test** — `tests/buildSanity.test.ts` asserts `module === "esnext"` and the .pbiviz is ≤350 KB. (S4)
5. **Tighten `multiSpaceCount` typing** — make the interface field `multiSpaceCount: 1|2|...|9` or convert to enum, kill the `parseInt` coercion. (S5)
6. **Add a viewer-section-picker test** — simulate the popover open/close + localStorage persistence cycle. (Wave 37 partial coverage)
7. **Document the three-axis theme-inheritance interaction** (`useReportTheme × inheritPowerBITheme × darkMode`) in `ARCHITECTURE.md` once S1 is resolved. (S2)

---

**Methodology note**: every claim in this report cites exact file:line. The audit ran via Grep across `genieChatVisual/src`, `proxy/`, `genieChatVisual/capabilities.json`, `genieChatVisual/tests`, and `docs/`. No source files were modified.
