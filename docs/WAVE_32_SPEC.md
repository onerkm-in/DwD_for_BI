# Wave 32 — Onboarding Wizard + Recipe Library + Whole-Config Test + Authoring Mode UX

> Implementation spec compiled from beast-mode investigation + live UX brainstorm. Estimated total: **7.5 dev-days** + **1 day Authoring Mode redesign** = **8.5 dev-days** (single dev, no parallelism). Add 1 day buffer → plan **9.5 days**.
>
> **Naming note:** the Authoring Mode UX redesign work targets the AI Insights authoring cluster which lives in **Section A** of the Setup tab (Authoring Mode + Analytics Domain + Custom AI Insights Sections JSON). Earlier drafts called this "Section B" — that's the Knowledge Base toggles, a separate concern. All Wave 32 references below use the corrected Section A label.

---

## Why this wave

The user feedback is direct: the visual has many features but discoverability is weak. A colleague picking it up cold would struggle. Wave 32 closes that gap with three additive shipments — none of them break existing deployments.

---

## 1. First-Time Wizard

### Files
- **Create** `genieChatVisual/src/setupWizard.tsx` (~480 LOC)
- **Create** `genieChatVisual/src/setupWizard.test.tsx` (~180 LOC)
- **Modify** `genieChatVisual/src/visual.tsx` (~40 LOC delta around line 1078 `isConfigured` and the tab-render switch near 2671)
- **Modify** `genieChatVisual/style/visual.less` (~80 LOC for card grid + step rail)

### Component shape
```tsx
<SetupWizard
  step: 'backend' | 'connect' | 'validate' | 'done'
  draft: Partial<GenieConfig>
  onCommit(cfg): void          // calls host.persistProperties
  onSkip(): void               // sets settings.wizardDismissed = true
  runConnectivityCheck, runTestQuestion  // existing fns, hoisted
/>
```

Internal state machine: `useReducer` with actions `SELECT_BACKEND | UPDATE_FIELD | NEXT | BACK | RUN_VALIDATION | COMMIT | SKIP`. Step transitions are linear except Validate, which can loop back to Connect on failure.

### Gating
Show wizard when `!isConfigured && !settings.wizardDismissed && activeGenieConfig?.spaceId == null`. Render in place of the Setup tab content (same parent container, NOT a modal — Power BI sandbox sizing is unreliable for overlays).

### Tests (vitest)
- `wizard.gating.test.tsx` (5 cases): zero-config shows; partial-config skips to Setup; dismissed flag respected; multi-space configured skips; theme-only changes don't trigger
- `wizard.state.test.tsx` (8 cases): backend selection; field validation per backend; Validate red→amber→green transitions; Skip path; Done primes example question

### Risk
Behavior-changing (changes first-paint UX for new visuals). Mitigation: dismiss flag persists in `settings.advanced.wizardDismissed: boolean`.

### Acceptance
Drop visual on blank canvas → wizard appears in <1s. Pick Proxy Genie → 3 fields → Validate shows two greens → Done → Chat tab active with placeholder *"Try: What were total sales last quarter?"*. Existing configured visuals never see the wizard.

---

## 2. Recipe Library

### Files
- **Create** `genieChatVisual/src/recipes/index.ts` (~60 LOC barrel + types)
- **Create** `genieChatVisual/src/recipes/presets.json` (~220 LOC for 6 presets)
- **Create** `genieChatVisual/src/recipes/recipes.test.ts` (~90 LOC)
- **Modify** `genieChatVisual/src/visual.tsx` Setup tab Section 0 (~120 LOC for picker UI + apply handler)

### Integration
New collapsible row inside existing **Section 0 (Quick Start)**, not a new section. Single `<select>` + "Apply preset" button + "Preview JSON" disclosure. Sits **above** the existing "Reset to defaults" button. Apply path reuses the same `host.persistProperties` write the wizard uses; preset values overlay onto current settings (does NOT clear unrelated keys like Appearance/Header — that's what Reset is for). Show diff preview before commit.

### Preset shape
```ts
{ id, label, description, requiresFields: string[], settings: DeepPartial<VisualSettings> }
```
6 presets per spec; secrets (token, hostUrl) listed in `requiresFields` are never baked in — UI prompts post-apply.

### Presets to ship
1. Single Genie + Proxy (dev)
2. Single Genie + Direct (lab)
3. Multi-space sync (3 domains)
4. Supervisor + 4 spaces (executive)
5. Azure OpenAI starter
6. Bedrock starter

### Tests (vitest)
- `recipes.shape.test.ts`: schema validation; all 6 presets parse; no preset contains a secret-like key
- `recipes.apply.test.ts`: apply preserves Appearance; overlay merges deep; requiresFields surface in UI prompt list

### Risk
Additive. Reset behavior unchanged.

### Acceptance
Pick "Multi-space sync (3 domains)" → preview shows 3 space slots populated → Apply → Setup re-renders with 3 space cards visible → token field still empty with red badge → fill token → Validate works.

### Parameterized presets (added per live UX feedback)
Each preset declares tunable values separately from the prose:
```json
{
  "id": "swot-analysis",
  "label": "SWOT Analysis",
  "params": {
    "revenue_threshold": { "type": "currency", "default": 5000, "label": "Revenue threshold for material items" },
    "time_window":      { "type": "period",   "default": "Q4",  "label": "Time window for analysis" },
    "currency":         { "type": "string",   "default": "USD", "label": "Currency code" }
  },
  "prompt": "Analyze the bound data as SWOT. Material items defined as values above {{params.revenue_threshold}} {{params.currency}} during {{params.time_window}}..."
}
```
When the author picks SWOT, they see a small param form (3 fields with sensible defaults). Apply interpolates at runtime. Eliminates the "preset says $5000 but my report is INR" footgun.

**Bonus**: AI-assisted "Suggest from data" mode proposes parameter values based on bound data ranges ("Your revenue values range $450–$89K — suggest threshold = $10K?").

**Effort delta**: +1.5 days on the recipes work (1.5 → 3.0 days). Files: `presets.json` schema extension, new `paramForm.tsx`, 5 vitest cases.

---

## 3. One-Click "Test my whole config"

### Files
- **Modify** `genieChatVisual/src/visual.tsx` — extract orchestrator `runFullDiagnostic()` near line 3823 alongside existing checks (~140 LOC); add footer button + results drawer (~80 LOC)
- **Create** `genieChatVisual/src/diagnostic.test.ts` (~70 LOC)

### Orchestrator
Sequential `Promise` chain (NOT parallel — proxy rate limits): `connectivity` → `testQuestion` → `runInsightsStage('overview')`. Each step records `{ name, status: 'pending'|'pass'|'fail', ms, detail }`. Total budget cap at 30s; per-step soft-cap at 12s with abort. Reuses existing `runConnectivityCheck`, `runTestQuestion`, and the insights pipeline (call `runInsights(['overview'])` directly, bypassing cache via a `force: true` flag — small additive flag on existing function).

### UI placement
Setup tab footer next to existing "Test connection" / "Test question" buttons (not top bar — keeps progressive disclosure intact). Results render inline as a 3-row checklist with timing chips; failures expose a "Copy diagnostic" button (sanitized — no token, host masked to `***.cloud.databricks.com`).

### Tests (vitest)
- `diagnostic.orchestration.test.ts` (5 cases): all-pass path; abort on connectivity fail (skip downstream); per-step timeout; result shape; sanitization of detail strings

### Risk
Additive — new button, no change to existing paths. Insights `force` flag is additive default-false.

### Acceptance
Click "Test my whole config" → 3 rows animate from spinner → green/red within 30s → timing visible (e.g. *"Connectivity 240ms · Question 1.8s · Insights 4.2s"*) → failure row expandable with redacted detail.

---

## 4. Authoring Mode mode-aware progressive disclosure

### Why
Live user feedback (May 2026): the Authoring Mode dropdown is at the top, but every control below stays visible regardless of which mode is active. The "Suggest from data" button (the call-to-action for AI-assisted) ends up at the BOTTOM of a long section list — the author has to scroll past manual JSON editors and section editors to reach it.

### Files
- **Modify** `genieChatVisual/src/setupStep5.tsx` Section B (~180 LOC for mode-aware visibility logic + reordering)
- **Modify** `genieChatVisual/style/visual.less` (~30 LOC for collapsed-state styling)
- **Create** `genieChatVisual/src/setupStep5_authoring.test.tsx` (~120 LOC for visibility tests per mode)

### Behavior per mode
**Preset mode** — Show Authoring Mode + Analytics Domain + read-only sections preview. Hide JSON editor, custom sections list, AI-Suggest panel.

**AI-assisted mode** — Show Authoring Mode + ✨ AI-Suggest panel **promoted to position 2** with prominent "Suggest from data" button + last-run status + read-only preview of proposed sections + small "Override AI proposal" link that reveals the manual editor on click. Auto-fire suggestion once on first selection (with opt-out).

**Custom mode** — Show all manual editing controls (current behavior preserved). Collapse AI-Suggest panel to a one-liner: "Want AI to propose sections? Switch to AI-assisted mode."

### Implementation note
Field-level visibility is data-driven from a `modeVisibility` map keyed by `insightsAuthoringMode`. Switching modes preserves all field values (existing guarantee unchanged); just toggles render flags. Add a hint badge to the mode dropdown labels: `Preset (recommended)` / `AI-assisted (auto-detect)` / `Custom (advanced)`.

### Tests (vitest)
- `authoring.visibility.test.tsx` (8 cases): each mode shows the right controls; switching modes doesn't lose values; AI-assist auto-fires once on first selection; "Override AI" link reveals manual editor; mode-switch hides without unmounting (preserves draft state).

### Risk
Behavior-changing (UX flow shifts), but settings model unchanged. Mitigation: add a "show classic Authoring layout" toggle in Section F (developer settings) so authors who prefer the always-visible layout can opt back in.

### Acceptance
- Open Setup with no config → pick AI-assisted → "Suggest from data" appears as the second control, no scrolling required.
- Pick Preset → only Analytics Domain visible below; JSON editor hidden.
- Switch from AI-assisted → Custom → manual editor appears with previously-typed values intact.

---

## Total estimate

| Piece | LOC | Tests | Days |
|---|---|---|---|
| Wizard | ~700 | 13 cases | 3.0 |
| Recipes (with parameterized preset params) | ~620 | 11 cases | 3.0 |
| Whole-config test | ~290 | 5 cases | 1.0 |
| **Authoring Mode UX redesign** | **~330** | **8 cases** | **1.0** |
| Integration, smoke, HANDOVER, FEEDBACK_TRACKER | — | smoke-full + smoke-rls-ols | 1.0 |

**Total: 9.0 dev-days** (single dev, no parallelism). Add 1 day buffer → **plan for 10.0 days** (or 11 with extra wizard edge-case time).

All three pieces are independently shippable; recommend wizard last so recipe library + diagnostic button can land mid-wave for early dogfooding.

---

## Why this is the right next wave

- **Closes the discoverability gap** — Wizard handles the "I don't know where to start" problem; Recipes handle the "I don't want to fill in 20 fields" problem; Whole-Config Test handles the "did I get it right?" problem.
- **Addresses the PepPulse narrative gaps** — Specifically softens the "configuration, not development" claim from "overstated" to "delivered" once Wizard + Recipes ship.
- **Pure addition-only** — No breaking changes to existing deployments. Existing configured visuals never see the wizard.
- **Sets up Wave 31** — A wizard that knows how to write `proxy/config.json` from in-visual settings is one step from Wave 31's "single source of truth" work.

---

*Spec compiled from beast-mode subagent investigation, May 2026.*
