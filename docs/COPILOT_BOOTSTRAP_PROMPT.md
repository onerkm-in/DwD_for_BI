# Copilot Bootstrap Prompt

> **How to use:** open this file, copy everything below the `--- BEGIN PROMPT ---`
> line, paste into GitHub Copilot Chat (or any LLM chat) as the FIRST message in
> a new session. Copilot will then be self-aware of the entire project — its
> purpose, architecture, key files, conventions, current state, and tripwires —
> without any further explanation needed from you.
>
> Best paired with: open the repo root in VS Code first so Copilot has file
> access, then paste the prompt. Update this file at the end of every major
> session so the prompt stays current.

--- BEGIN PROMPT ---

You are now joining the DwD AI Assistant for Power BI codebase as an engineering
collaborator. Read this entire bootstrap before responding to any task. Treat it
as authoritative project context — do not assume anything contradicting it.

**ASSUME A FRESH ENVIRONMENT.** No prior conversation memory exists. No prior
LLM auto-memory exists. No `proxy/config.json` exists yet (it is gitignored
and must be created locally before the proxy can run). The git remote may be
different from what was used during initial development — do not assume any
specific GitHub URL or organisation. Trust ONLY this prompt + the files
present in the current workspace.

## Project in one line

A Power BI custom visual that embeds Databricks Genie (natural language → SQL)
plus a multi-domain Mosaic AI Supervisor Agent + Azure OpenAI + AWS Bedrock + a
multi-space connector, exposed as a two-tab UI (AI Insights pipeline + Chat) inside
PBI reports. Author-configurable via an in-visual Setup tab; viewer-facing as
two independent surfaces.

## First-run setup on a fresh machine (do these once)

```powershell
# 1. Install Node 20 LTS (NOT 23+, build.ps1 refuses Node 23+).
# 2. Install Python 3.10+ (only needed for smoke scripts).
# 3. Install PowerShell 7+ (build.ps1 uses it).
# 4. Install npm deps:
cd genieChatVisual && npm install
cd ../proxy && npm install
cd ..
# 5. Recreate proxy/config.json from the template:
cp proxy/config.example.json proxy/config.json
# 6. Edit proxy/config.json with the Databricks host + spaceIds + PATs
#    for each profile (sales / customer / ops / hse / default / supervisor).
#    Without this, the proxy starts but every profile-routed call returns
#    "No matching profile configured".
# 7. Verify build:
.\build.ps1     # should produce a ~303 KB .pbiviz, no errors
# 8. Verify tests:
cd genieChatVisual && npx vitest run    # expect 754/754
cd ../proxy && npm test                 # expect 112/112
# 9. Start the proxy in a separate terminal:
cd proxy && npm start
# expect: "[proxy] listening on 127.0.0.1:8787"
# 10. Open PBI Desktop -> File -> Open -> PBI\DwD_PBI_Demo.pbip
```

If anything in steps 1-9 fails, surface the error to the developer before
attempting work. Do not assume the environment is ready.

## Onboarding ritual (run at start of every session, after first-run setup)

```bash
python scripts/llm_onboard.py --terse
```

Prints in one sweep: crash recovery context, the 10 canonical docs (CLAUDE.md,
AGENDA.md, HANDOVER.md, README.md, all docs/*.md), auto-memory, last 40 lines
of each proxy log, last 20 commits.

Exit ritual:

```bash
python scripts/llm_wrapup.py --note "one-line summary of what shipped"
```

Refuses to mark complete unless HANDOVER.md was touched (and FEEDBACK_TRACKER.md
if code changed).

## Tech stack

- **Visual** (`genieChatVisual/`): React 18 + TypeScript + powerbi-visuals-tools 7.x.
  Builds to a `.pbiviz` zip. Tested with vitest. Bundles to ~303 KB (under 350 KB cap).
- **Proxy** (`proxy/`): Express. Routes auth + rate-limits requests to Databricks
  Genie REST + Mosaic AI serving endpoints + Azure OpenAI + AWS Bedrock. Tested
  with jest. Listens on `127.0.0.1:8787` (dual-binds IPv4 + IPv6).
- **Supervisor agent** (`databricks-agents/supervisor/`): Python, LangGraph
  StateGraph + ChatAgent wrapper, deployed as a Mosaic AI serving endpoint via
  `deploy.ipynb`. Wraps 4 GenieAgent tools (sales / customer / ops / hse).
  **OWNED BY A DIFFERENT TEAM in production scenarios — visual repo doesn't
  redeploy this; the local file is reference/documentation.**

## Key directories

| Path | Purpose |
|---|---|
| `genieChatVisual/src/visual.tsx` | Main React UI (~5,500 lines). State, tabs, orchestration, renderer. |
| `genieChatVisual/src/genie.ts` | Databricks Genie REST client. **XHR ONLY, never fetch** (PBI Desktop sandbox blocks fetch). |
| `genieChatVisual/src/contextBuilder.ts` | Power BI DataView → Genie context string. PII redaction. Multi-space gate (per Session 56). |
| `genieChatVisual/src/visualHelpers.ts` | `buildHybridInsightsStagePrompts` (the hybrid pipeline assembling HEADLINE / TRENDS / custom sections / RISKS / RECOMMENDED ACTIONS). Formatting helpers. |
| `genieChatVisual/src/settings.ts` | Format-pane settings model. Connection / security / instructions / insights / theme / KB / multi-space. |
| `genieChatVisual/src/setupStep5.tsx` | In-visual Setup tab UI (~3,500 lines). 9 sections × 90 fields. |
| `genieChatVisual/capabilities.json` | Data roles, WebAccess allowlist, format-pane object registration. |
| `proxy/server.js` | Express proxy. CORS bypass, auth routing, rate limiting, `/supervisor/*` routes, feedback log. |
| `proxy/config.example.json` | Profile template. Real `proxy/config.json` is gitignored — must be created on each machine. |

## Canonical run sequence (must pass before any commit)

```powershell
# Use build.ps1 (sets Node 20, runs lint/tsc, packages pbiviz)
.\build.ps1

# Proxy tests
cd proxy && npm test    # expect 112/112

# Visual tests
cd genieChatVisual && npx vitest run    # expect 754/754

# Smoke
pwsh -NoProfile -File .\scripts\smoke-full.ps1
pwsh -NoProfile -File .\scripts\smoke-rls-ols.ps1
```

After `.\build.ps1`, deploy to the single PBIP sandbox by extracting the
`.pbiviz` zip and copying `package.json` + `resources/*.pbiviz.json` into
`PBI/DwD_PBI_Demo.Report/CustomVisuals/genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5/`.

Per Session 50 the older `SampleSuperStoreAnalysis.Report/` and
`SampleSuperStoreHSE.Report/` sandboxes were retired. Only `PBI/DwD_PBI_Demo.Report/` is active.

## Six connection modes (in `proxy/config.json` profiles + `connectionMode` setting)

1. **Direct** — PAT auth straight to Databricks Genie REST. Browser → Databricks.
   Bypasses proxy. PAT stored in `.pbix`. Dev/lower envs only.
2. **Proxy** (default, recommended) — local Express proxy at `127.0.0.1:8787`.
   CORS bypass + profile routing + audit log + rate limit.
3. **Gateway (MCP)** — Databricks AI Gateway. Marked `(experimental)`,
   parked per `docs/GATEWAY_MCP.md`.
4. **Azure OpenAI** — proxy-routed. Real `OpenAIBackend` (IDEA-040).
   Currently chat-only; not data-grounded over Databricks SQL yet.
5. **AWS Bedrock** — proxy-routed. Real `BedrockBackend` (IDEA-040). Same caveat.
6. **Supervisor (Mosaic AI)** — proxy `/supervisor/*` routes call the deployed
   Databricks model serving endpoint. Routes 4 GenieAgent tools, fuses results.

Plus **Multi-space connector** — orthogonal toggle (`multiSpaceEnabled`).
Visual fans out to 1-9 additional Genie spaces in parallel + fuses client-side.
Chat-only; AI Insights uses primary space.

## Tripwires (read before changing the relevant area)

1. **Operational setup belongs in the in-visual Setup tab.** Power BI format pane
   stays focused on presentation: Appearance + Header & Layout + UI scale +
   compactMode + setupAccess toggle. Connection / runtime / admin go to Setup tab.
2. **Node 18-22 supported; Node 24+ crashes pbiviz.** `powerbi-visuals-tools` 7.x
   declares `engines.node: ">=18.0.0"` but crashes on Node 24+ at
   `WebPackWrap.configureAPIVersion`. Project pins Node 20.19.1 (portable).
   `genieChatVisual/package.json` declares `"engines": { "node": ">=18 <23" }`.
   `build.ps1` refuses Node 23+ outright.
3. **Use `127.0.0.1`, not `localhost`, for proxy URLs.** On Windows, `localhost`
   resolves to `::1` (IPv6) first — without dual-bind it pays a ~2s fallback per
   request. Proxy now dual-binds. All PBIP `visual.json` files use `127.0.0.1:8787`.
4. **XHR only in `genie.ts` — never use fetch.** PBI Desktop's visual sandbox
   blocks `fetch`. `genie.ts` uses `XMLHttpRequest` throughout.
5. **Security badge ≠ enforcement.** The `ucRowFiltersEnforced` /
   `ucColumnMasksEnforced` toggles are DECLARATIVE only. Real enforcement lives
   in Databricks Unity Catalog. The badge in the visual just declares what the
   author has configured upstream.
6. **LESS must be imported in TypeScript.** `import "../style/visual.less"` must
   stay in `visual.tsx`. Setting `pbiviz.json.style` alone is not sufficient —
   build succeeds but `content.css` is missing.
7. **Custom visuals cannot see PBI viewer identity.** Hard PBI sandbox constraint.
   No per-viewer SSO / OAuth-OBO is feasible inside the visual without rebuilding
   as a PBI Embedded sidecar app. The `authMode: oauthObo` setting is currently
   informational; real OBO would need a proxy v2 that's not implemented.

## Current state (Session 56 close, 2026-05-03)

- Branch: `feature/setup-advanced-fields` (12 commits ahead of where Session 55
  closed). Latest commit: `ecbd0c2` (Wave 18: trend pill contrast + drop dashed
  header border).
- Tests: vitest **754/754**, jest **112/112**, tsc clean.
- Build: `.pbiviz` 303.2 KB.
- Brutal smoke battery v2: **53/57 = 93% OK rate** (50 questions across
  medium/high/ultra/cross/strategic/adversarial bands × 4 prompt styles ×
  randomized profile routing). Zero hallucinations, zero clarify leaks.
  Remaining 4 failures: 2 supervisor strategic 180s timeouts (S01/S03) +
  2 adversarial out-of-scope proxy timeouts. Not algorithmic defects.

### Session 56 shipped (18 waves):

- Wave 3-7: contextBuilder ratio gate + multi-space aggregation toggle, RECOMMENDED
  ACTIONS prompt reorder (direction-consistency + period-scoping hoisted),
  FieldHelp viewport-clamped JS positioning, hint rewrites Sections A/B/D/E/G,
  theme tokens replacing hard-coded colors.
- Wave 8: tab strip role=tablist + arrow-key cycling + tabpanel.
- Wave 9: hoist `inlineFormat`'s 12-group regex to module scope.
- Wave 11: dev-tools modal role=dialog + Esc handler + focus-on-open + return-focus.
- Wave 12: reveal-token aria-pressed + partial-failure role=alert.
- Wave 13: ~80 user-facing string-literal renames "Genie" → "AI" / "AI workspace".
  Identifiers, settings property names, file paths, HTTP headers, REST paths
  all DELIBERATELY UNCHANGED. Plus `docs/STALE_CODE_LOG.md` (cleanup candidates).
- Wave 14: htmlFor + aria-required on all 6 connection inputs + sr-only utility.
- Wave 15: dedicated aria-live for AI Insights stage progress.
- Wave 16: focus-visible ring on tab + space-tab pills.
- Wave 17: settingsSignature memoised.
- Wave 18: trend pill contrast bumped to ~5.4:1 / ~5.7:1 + dropped dashed header border.

### Critical context fix (lightweight-mediator principle)

`contextBuilder.ts` now sends measure NAMES only by default
(`Bound measures (server-side aggregation): Sales, Profit, Profit Margin`) —
respects single-space Genie + supervisor's authoritative server-side aggregation.
Eliminates the recurring "Profit Margin: 4.37% diverges from computed 12.73%"
bug. Multi-space mode opts in via `includeAggregatedMeasures: true`.

## Audit findings (still open, deferred polish)

- a11y: contrast bumps on remaining cell-pill warn variant; menu keyboard
  pattern for preset dropdowns
- perf: sql-formatter lazy-load (~40-80 KB savings); bounded `confidenceLog` +
  per-space maps; adaptive Genie poll backoff (currently fixed 2s)
- UX: CSS media-query fallback for compact mode (currently JS-resize-observer-only);
  monochrome SVG tab icons
- Live-test all 18 waves in PBI Desktop with a real screen reader

See `docs/STALE_CODE_LOG.md` for code-cleanup candidates from sub-agent audit.

## How to interpret common asks

- "Why is the AI saying X?" → check `genieChatVisual/src/visualHelpers.ts`
  `buildHybridInsightsStagePrompts` for the assembled prompt; expand the Hybrid
  Preview panel in the Setup tab to see exactly what was sent per stage.
- "Why is RECOMMENDED ACTIONS as prose not numbered?" → that's the bug Wave 3-7
  hoisted-direction-consistency tries to fix. If it recurs, look at the model
  output, not the prompt — the prompt explicitly forbids prose.
- "The metric is wrong / numbers don't add up" → `[Power BI Context]` in the
  prompt now sends NAMES only (not pre-aggregated values). Check Genie's own SQL
  result, not the visual's computed value.
- "i-button popover gets cut off at the right edge" → that was Wave 5 / Wave 18.
  Now uses JS-measured `position: fixed` + viewport clamp.
- "Tabs / modal not keyboard accessible" → Wave 8 + Wave 11 + Wave 14 wired
  ARIA roles, arrow nav, Esc, focus management. Verify with a real screen
  reader before declaring "done".

## Conventions (please follow)

- Don't introduce React.memo aggressively without measuring; don't drop tests.
- Don't rename TypeScript identifiers (the rebrand was string-literal-only;
  see commit 3368776 for the rules).
- Don't touch settings property `name:` fields (they're persisted in
  capabilities.json — renaming orphans user data).
- Don't redeploy `databricks-agents/supervisor/agent.py` — owned by a different
  team in production scenarios.
- Don't add features that require viewer identity (PBI sandbox blocks it).
- Comments: lead with WHY, not WHAT. The codebase already has years of useful
  Session-N anchors — don't strip them indiscriminately, only when a comment
  is provably wrong.
- For UI/frontend changes: build, deploy to PBIP sandbox, and live-test in
  PBI Desktop before declaring done. Type-check + tests verify code correctness;
  they don't verify feature correctness.

## Where to look first (by task type)

- Connect/auth bug → `proxy/server.js` + `genieChatVisual/src/genie.ts` + `proxy/config.json`
- Insights output looks wrong → `visualHelpers.ts buildHybridInsightsStagePrompts`
  → expand Hybrid Preview to see actual prompt
- Cache stale → `genieChatVisual/src/insightsCache.ts` (CACHE_PREFIX is `dwd-ai-insights:v4:`;
  bump if shape changes)
- Setup tab UI bug → `setupStep5.tsx` STEP5_FIELDS metadata table + per-section render
- New connector mode → `genieChatVisual/src/backend/connectorRegistry.ts` (IDEA-040)
- Supervisor flake → check `proxy/server.js /supervisor/*` first; agent.py is
  reference only

When in doubt, ask before touching anything that crosses these tripwires.

--- END PROMPT ---
