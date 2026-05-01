# Settings Cockpit Refactor Screening

Date: 2026-04-30

Scope: end-to-end screening of the Power BI custom visual settings surface, with special focus on AI Insights, Chat, generic Power BI settings, RLS/OLS/security posture, custom code, incomplete work, and refactor risk.

## Executive Call

Yes, the idea is directionally correct: AI Insights and Chat should become separate authoring modules, and generic host/runtime settings should not be mixed into the same Step 5 form.

Claude's caution is valid only against doing this as one immediate big-bang refactor. The current code has enough persistence, runtime, and test coupling that a direct rewrite would be risky. The right move is to start the refactor now as a staged architecture track:

1. Fix settings persistence guardrails first.
2. Freeze a taxonomy of generic versus AI Insights versus Chat settings.
3. Add new scoped settings with legacy fallback.
4. Split the setup UI into feature-gated sub-tabs.
5. Rewire runtime reads after migration coverage exists.

In short: take it up, but do it as a controlled engine separation, not a cockpit demolition.

## Screening Method

Validated by reading and tracing:

- `genieChatVisual/src/settings.ts`
- `genieChatVisual/capabilities.json`
- `genieChatVisual/src/setupDraft.ts`
- `genieChatVisual/src/setupStep5.tsx`
- `genieChatVisual/src/setupStep5Guided.tsx`
- `genieChatVisual/src/setupStep5Validation.ts`
- `genieChatVisual/src/visual.tsx`
- `genieChatVisual/src/visualHelpers.ts`
- `genieChatVisual/src/contextBuilder.ts`
- `genieChatVisual/src/connectionMatrix.ts`
- `genieChatVisual/style/visual.less`
- `AGENDA.md`, `HANDOVER.md`, `CLAUDE.md`, `docs/REPORT_AUTHOR_GUIDE.md`

Validation commands:

- `npm run typecheck` - passed
- `npm test` - passed, 13 files / 645 tests
- Settings-to-capabilities parity scan - found drift, detailed below

## Current Architecture

The persisted settings model is a single `genieSettings` object. All groups must remain in `GenieSettingsCard.groups` so Power BI walks them, even when they are hidden from the format pane. This is documented in `settings.ts` around the composite card and projection logic.

The in-visual Setup tab has a process-driven connection flow and a very large Step 5 form:

- Step 1 to 3: connection transport/backend/details, driven by `connectionMatrix.ts`.
- Step 4: validation/test question.
- Step 5: advanced/guided operational settings, driven by `setupStep5.tsx`.

Step 5 currently has Sections 0 and A through G:

- 0: enabled feature gate
- A: AI behaviour, but actually includes shared Chat/Insights context settings
- B: analytics knowledge base
- C: security and access declarations
- D: multi-space
- E: supervisor/fusion
- F: developer surface
- G: Genie space sync

Runtime feature gating exists, but only at the tab and auto-fire level:

- `enabledFeatures` hides or shows the runtime AI Insights and Chat tabs.
- `chatOnly` skips the AI Insights auto-fire.
- The Setup form still renders the same broad settings surface.

That means the current UX can still show settings that have no effect in the selected feature mode. This validates the user's concern.

## Key Findings

### 1. AI Insights and Chat are still coupled

Section A is named "AI behaviour", but it includes settings that shape both Chat and AI Insights:

- `genieFields`
- `domainGuidance`
- `sendContextToGenie`
- `kbEnabled` and related KB toggles through shared `kbFlags`

Evidence:

- `setupStep5.tsx` Section A includes `genieFields`, `domainGuidance`, `sendContextToGenie`, and AI Insights fields together.
- Chat calls `buildGenieRequest(..., props.settings.domainGuidance, props.settings.sendContextToGenie, { kbFlags })`.
- AI Insights stages also call `buildGenieRequest(..., props.settings.domainGuidance, props.settings.sendContextToGenie, { kbFlags })`.

Impact: an author cannot tune Chat and AI Insights independently. The only workaround is mental bookkeeping.

Recommendation: duplicate intentionally:

- `insightsDomainGuidance`
- `chatDomainGuidance`
- `insightsGenieFields`
- `chatGenieFields`
- `insightsSendContext`
- `chatSendContext`
- `insightsKb*`
- `chatKb*`

Keep an optional global preamble only as a shared convenience, never as a hidden dependency.

### 2. The feature gate is runtime-only, not setup-structural

`enabledFeatures` is a useful start, but it currently changes runtime tabs and auto-fire behavior more than the authoring experience.

Impact: Chat-only authors still see AI Insights-oriented form areas; Insights-only authors still see Chat/multi-space/supervisor/dev flow areas. This is the cockpit problem.

Recommendation:

```text
both         -> Setup tabs: AI Insights | Chat
insightsOnly -> Setup tab: AI Insights
chatOnly     -> Setup tab: Chat
```

No "this setting has no effect in mode X" hints should remain after the split. If a setting has no effect for a module, it should not be visible in that module.

### 3. Settings persistence has a real loophole

The settings model defines editable fields that are missing from `capabilities.json`:

- `refreshInsights`
- `supervisorSynthesisProfile`
- `supervisorAutoFusion`
- `supervisorSynthesisPrompt`

Evidence:

- These fields exist in `settings.ts`, `setupDraft.ts`, and `setupStep5.tsx`.
- The capability parity scan found them absent from `capabilities.json`.
- `npm test` still passes because existing tests compare `SetupDraft` to `toGenieVisualSettings`, not to `capabilities.json`.

Impact: Power BI property persistence can silently drift or reject/no-op writes for those fields. This is high risk before adding more split settings.

Recommendation:

- Add the missing capability properties.
- Add a unit test that parses `capabilities.json` and asserts every persisted `GenieVisualSettings` field intended for `persistProperties` is declared.

### 4. Validation is visible, but Apply does not enforce it

`setupStep5Validation.ts` has useful validators. It can mark errors such as an invalid supervisor endpoint. The comments say validation is used to refuse persist when `overall` is `err`, but `SetupPanel.handleApply()` currently writes the entire draft via `host.persistProperties()` without checking `validateAll()`.

Impact: authors can persist structurally invalid advanced settings.

Recommendation:

- Block Apply when any section validation result is `err`.
- Keep warnings/info non-blocking.
- Add a test for "invalid Section E cannot Apply".

### 5. Generic versus feature-specific ownership is inconsistent across docs

There are two competing directions:

- `CLAUDE.md` says operational setup belongs in the in-visual Setup tab and Power BI format pane should stay presentation-focused.
- `AGENDA.md` IDEA-038 says generic infrastructure should move to the Power BI format pane, including connection/security/dev/feature gate.

Impact: future changes can fight the documented tripwire.

Recommendation: update the rule before implementing:

- Power BI format pane owns stable generic host/runtime settings.
- In-visual Setup owns feature-specific authoring workflows.
- Connection is the only gray area because the current in-visual flow has profile discovery and validation. If moved to the format pane, keep a read-only status/test panel in Setup.

### 6. File and module size are now a maintenance risk

Observed sizes:

- `visual.tsx`: 4,371 lines
- `setupStep5.tsx`: 2,805 lines
- `settings.ts`: 1,167 lines
- `visualHelpers.ts`: 1,779 lines
- `visual.less`: 6,328 lines

This is not automatically bad, but here the large files carry mixed concerns: runtime orchestration, rendering, settings metadata, validation UI, prompt construction, and feature-specific UX.

Impact: a broad rename/refactor already caused a critical regression, documented in `HANDOVER.md`. The bigger the coupled surface, the easier it is for another sweep to change behavior accidentally.

Recommendation: split by ownership, not by arbitrary size:

- `setupShell.tsx`
- `setupSettingsTaxonomy.ts`
- `aiInsightsSetup.tsx`
- `chatSetup.tsx`
- `settingsMigration.ts`
- `capabilitiesParity.test.ts`

### 7. Incomplete or junk-like edges

Not fatal, but worth cleaning during the refactor:

- Guided Page 6 still presents Trusted SQL examples as a placeholder even though Section G now has the editor.
- Section G SQL example `Validate` button is disabled.
- `setupStep5.tsx` has `void setDraftField; // reserved for future targeted setters`.
- `setupStep5Guided.tsx` uses a runtime `require("./setupStep5").STEP5_FIELDS` to avoid circular dependency.
- `visual.less` has duplicate setup and modal selector regions from incremental additions.

Recommendation: remove or complete these while splitting modules. Do not carry placeholders into the new module architecture.

## Proposed Taxonomy

### Power BI Format Pane

Use for stable, generic, host/runtime settings:

- `enabledFeatures`
- connection mode and base connection fields, if we accept losing some guided validation ergonomics
- `authMode`
- `ucRowFiltersEnforced`
- `ucColumnMasksEnforced`
- `showSetupAccess`
- `devMode`
- `showSql`
- `showTrace`
- `showGuidedFilters`
- `allowReportActions`
- appearance, theme, header, layout, UI scale, compact mode

Nuance: connection fields are generic, but they benefit from the current Setup wizard's profile discovery and test question. My recommendation is to keep the validation/test experience in Setup even if the values move to the format pane.

### AI Insights Setup

Use for AI Insights-specific authoring:

- `insightsAuthoringMode`
- `insightsDomain`
- `insightsCustomSections`
- `insightsPrompt`
- `insightsCacheTtlMinutes`
- refresh trigger
- `insightsDomainGuidance`
- `insightsGenieFields`
- `insightsSendContext`
- `insightsKbEnabled`
- `insightsKbChartRules`
- `insightsKbStatRules`
- `insightsKbReportingRules`

Flow recommendation: a single vertical guided flow. Avoid nested advanced accordions unless an area is truly rare.

### Chat Setup

Use for conversational behavior and operational Chat features:

- `chatDomainGuidance`
- `chatGenieFields`
- `chatSendContext`
- `chatKbEnabled`
- `chatKbChartRules`
- `chatKbStatRules`
- `chatKbReportingRules`
- multi-space settings
- supervisor/fusion settings
- Genie space sync
- chat history settings
- feedback/history identity guidance

Flow recommendation: use a horizontal or side-by-side guided layout only where fields naturally compare, such as multiple spaces. Keep each feature's advanced section module-specific.

## Migration Approach

Do not rename old settings in place.

Add new scoped fields and read them with fallback:

```ts
const insightsDomainGuidance =
    settings.insightsDomainGuidance || settings.domainGuidance;

const chatDomainGuidance =
    settings.chatDomainGuidance || settings.domainGuidance;
```

Then:

1. Populate both new copies from legacy fields on first read.
2. Keep legacy fields for existing PBIP compatibility.
3. Update runtime reads to scoped fields.
4. Update Setup UI to write scoped fields only.
5. After one compatibility window, mark legacy fields as hidden/read-only migration fields.

## Suggested Phase Plan

### Phase 0 - Guardrails first

- Add missing `capabilities.json` fields.
- Add settings/capabilities parity test.
- Enforce validation errors on Apply.
- Align `CLAUDE.md`, `AGENDA.md`, and author docs on generic versus feature ownership.

### Phase 1 - Taxonomy and migration skeleton

- Add scoped settings to `GenieVisualSettings`, `settings.ts`, `capabilities.json`, and `SetupDraft`.
- Add migration/fallback helper.
- Add tests for old PBIP values hydrating both new modules.

### Phase 2 - Setup shell split

- Add `setupShell.tsx`.
- Render feature-gated tabs from `enabledFeatures`.
- Keep existing sections embedded temporarily, but behind the new shell.

### Phase 3 - AI Insights module

- Move Section A's Insights-specific controls into `aiInsightsSetup.tsx`.
- Move AI-assisted suggestion panel, DomainPicker, CustomSectionsEditor, and HybridPreview.
- Remove Chat/generic fields from AI Insights setup.

### Phase 4 - Chat module

- Move multi-space, supervisor/fusion, Section G, history-related UX, and Chat-specific context settings into `chatSetup.tsx`.
- Complete or remove SQL Validate stubs.

### Phase 5 - Runtime rewire

- `runInsights` reads only `insights*`.
- `runAssistant`, `runSyncedAssistant`, and `runFusion` read only `chat*` except for explicit global infrastructure.
- Update cache keys to include scoped settings.

### Phase 6 - Cleanup

- Delete old Step 5 metadata that no longer maps to a visible module.
- Remove no-effect hints.
- Remove placeholder guided pages.
- Split CSS by setup module or at least group selectors by module.

## Final Recommendation

Take the refactor. The current design is already at the point where more AI Insights work will make the settings page harder to reason about. The feature gate was the right first step, but it is incomplete because it does not split the authoring surface.

The safest decision is not "do nothing"; it is "start with guardrails, then split deliberately." Duplication is acceptable here because AI Insights and Chat are different products sharing one visual frame. Separate engines will make the code easier to follow, easier to test, and much clearer for report authors.

