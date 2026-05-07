# PepPulse — Roadmap, Specs & Audits (Consolidated)

> **Active agenda, original solution blueprint, wave specs, UX audits, narrative audits, and refactor screening — one file.**
>
> Use this when you want to understand priorities, what is queued / parked / shipped, and the design rationale behind upcoming waves.
>
> **Cross-references:** [`INDEX.md`](INDEX.md), [`AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md), [`ARCHITECTURE.md`](ARCHITECTURE.md), [`HANDOVER.md`](HANDOVER.md), [`CONTINUITY.md`](CONTINUITY.md), [`RELEASE.md`](RELEASE.md).


---

## Part 1 — Active Agenda — Now / Next / Backlog / Recently Shipped

*Source: `docs/AGENDA.md` — original title: "UniBridge AI for Power BI — Active Agenda / Checklist".*

## UniBridge AI for Power BI — Active Agenda / Checklist

> **Purpose:** rolling priority list. Read first by every LLM onboarding to this repo (after CLAUDE.md and the latest HANDOVER block). Updated at the end of every session.
> **Maintenance:** keep this file ≤ 1 screen. When an item ships, move it from **Now** / **Next** to **Recently shipped** with the session number; when shipped items pile up, prune the oldest.
> **Source of truth for status:** [docs/FEEDBACK_TRACKER.md](docs/CONTINUITY.md) (BUG-NNN / IDEA-NNN). This file is the *roadmap view*, not the ticket database.

---

### 🟢 Now — actively in flight

- **IDEA-039 — AI Insights gold-standard sprint (Session 50) ✓ shipped** — All 9 anomalies fixed, KPI tile grid + right-docked drawer + 2-column body shipped, Setup density pass shipped (TXT-A4 sections + TXT-A5 wizard pages), empty + error states redesigned (TXT-A1 + TXT-A2), 9 renderer-edge-case fixture tests added (TXT-D1). Public release notes in [`docs/RELEASE_NOTES.md`](docs/RELEASE.md). Headline summary in HANDOVER Session 50 close block. **Outstanding (next session)**: wire TXT-A3 component tooltips + aria-labels (a11y polish); wire TXT-B + TXT-C as Setup-tab preset library; final commit + PR. Doc network map added at [`docs/DOCUMENT_MAP.md`](docs/INDEX.md).
- **IDEA-038 — Setup tab cockpit refactor (Session 50+, ~7-9 days)** — Split Setup into AI Insights and Chat sub-tabs, push generic infra (connection, auth, RLS/OLS, theme, layout, dev surfaces) back to Power BI format pane, decouple per-feature settings (each gets its own `domainGuidance`, `genieFields`, KB toggles, `sendContextToGenie`). New `setupShell.tsx` renders sub-tabs based on `enabledFeatures`. Phase 3 of IDEA-039 ships the `insightsDomainGuidance` wedge — full split picks up after Insights gold-standard lands. Phased plan: 49.21 spike → 49.22 settings duplication + migration → 49.23 format-pane reshuffle → 49.24 shell + tab split → 49.25 AI Insights module → 49.26 Chat module → 49.27 runInsights/runAssistant rewiring → 49.28 test rewrites → 49.29 docs.
- **Live-test pending in PBI Desktop (Session 48 redesign + Session 47 + Session 46)** — Open `PBI/DwD_PBI_Demo.pbip` → Setup capsule → Edit Configuration → Step 5 and exercise the full redesign: mode toggle (Guided ↔ Advanced), Section 0 feature gate (radio + tab-strip hide), every section's (i) popovers, search bar (`kb`, `multi`, `supervisor` queries), step-level Export / Import JSON, Show diff modal, Reset all, Validate toggle, per-section presets dropdown, Section D per-slot status dots, Section F bulk on/off, Section G Load from Genie + Show diff + (with caution) Push to Genie. Confirm round-trip after save+reopen.
- **BUG-015 follow-up** — add a jest assertion that every cost-bearing route in `proxy/server.js` has both `rateLimitMiddleware` and `sharedKeyMiddleware` mounted. Especially urgent now that 48.12 + 48.16 added two new `/assistant/space-*` routes that share the gating via the prefix mount.
- **Optional polish** — add `displayName` + `dataDomain` per profile in local `proxy/config.json` (gitignored). Without it the proxy uses title-cased fallbacks (`hse → Hse`) which work but are suboptimal; with it labels read as `HSE helper`, `Customer & returns helper`, etc. Documented in `proxy/config.example.json`.

---

### 🟡 Next — Databricks-first closeout

(Empty — all queued items are now shipped or parked. See **Live-test pending** in the Now slot above and **Low priority parked** below.)

---

### 🟣 Low priority — parked

- **Gateway MCP end-to-end** — explicitly parked per user direction. Plan + regression-risk gates locked in [`docs/GATEWAY_MCP.md`](docs/AUTHOR_GUIDE.md). High-risk, requires real Databricks AI Gateway + dedicated branch. Pick up when there's time and a workspace to test against; the demo page `pg_genie_gateway` already carries the experimental marker so users aren't surprised.
- **IDEA-016 phase 3** — Databricks SQL profile table + secret manager loaders, layered behind the existing `profileRegistry`. Phase 2 (env-var loader) shipped in Session 41; phase 3 needs async I/O wrapped in a sync facade with a cache. Useful when an organisation already centralises secrets in Azure Key Vault / Databricks Secrets / AWS Secrets Manager.
- **IDEA-019** — Azure OpenAI + AWS Bedrock demo pages (gated on real cloud-AI creds; IDEA-018 parent shipped).
- **IDEA-021** — In-app proxy configuration (hybrid). Move admin-tunable profile fields (host/token/spaceId/warehouseId/schemaContext) behind a `/admin/profiles` write endpoint persisting to a sidecar `profiles.json`, and end-user-tunable fields (displayName/dataDomain/suggestedQuestions/crossDomainNotes) behind a session-scoped `/session/profile-overrides` endpoint that holds in-memory only. Setup tab in the visual becomes the configuration surface. Auth: separate `GENIE_PROXY_ADMIN_KEY`. **Parked** — needs alignment on persistence target, auth split, and bootstrap behaviour before code. Foundation already mapped; revert from this branch is clean.
- **IDEA-034** — Move stable formatting rules from renderer (`inlineFormat`) into stage prompts (`buildInsightsStagePrompts`). Hybrid is the right answer per design analysis: section-aware suppression, ambiguous-direction normalisation, year/ordinal rejection move prompt-side; markdown structural parsing, status-icon → chip mapping, defensive fallbacks stay renderer-side. **Parked at user's direction** — un-park alongside BackendAdapter abstraction (IDEA-023 / Sprint B) so the prompt-side changes happen once across all adapters rather than refactor-twice. Full design notes + risk analysis in FEEDBACK_TRACKER.

---

### 🟣 After Databricks closeout — Cloud-AI backends

6. **IDEA-019** — Azure OpenAI + AWS Bedrock demo pages. Add real profiles to gitignored `proxy/config.json`, smoke each through the proxy, then add **Page · Azure OpenAI** and **Page · AWS Bedrock** to the demo PBIP. Document model/region/KB-ID surfacing in the Setup summary. Out of scope: production hardening (rate limits, IAM scoping, secret rotation).

---

### 🔵 Backlog — captured but not yet sequenced

- **IDEA-044 — Rich export/download** (parked, low priority). Many users asking for proper export beyond the current limited copy/clipboard. Requirements gathered so far:
  - Well-formatted PDF export of an AI Insights run (the full 5-section pipeline, with title/date/source, color pills preserved, page breaks per section)
  - Excel export of the underlying dataset (when Genie returns rows, give the viewer the raw table they can pivot/filter — not just the rendered HTML)
  - CSV export of the same dataset (lighter alternative for analyst workflows)
  - Likely also: PNG of a single Insights section (for pasting into decks)
  - Open design questions: where does the export button live (per-card vs global toolbar), does PDF use server-side rendering (proxy + headless Chromium) or client-side (pdf-lib in the visual bundle, ~+200KB), how to handle multi-space fan-out output, watermarking / provenance footer requirements
  - Discuss before code — wedge could land in `proxy/export/` for server-side render or `genieChatVisual/src/export/` for client-side. User to confirm priority and scope when ready.

(Other backlog: BUG-001 / BUG-002 / BUG-003 / BUG-006 / BUG-009 / BUG-013 / BUG-014 · IDEA-004 / IDEA-006 / IDEA-008 / IDEA-009 / IDEA-010 / IDEA-011 / IDEA-012 / IDEA-013 / IDEA-014 / IDEA-015 / IDEA-016 phases 1+2 / IDEA-017 / IDEA-018 / IDEA-020 are all closed in this branch. Live-test in PBI Desktop is the only remaining work; Gateway MCP + IDEA-016 phase 3 + IDEA-019 are parked under Low priority.)

- **BUG-013** — Supervisor fusion output leaks "Genie space" jargon and internal profile keys ("as reported by the sales Genie space", "ops and hse Genie spaces were unavailable…"). Generic-only fix: rewrite supervisor synthesis prompt + strip the phrase "Genie space" from all KB / proxy / rule strings, anonymise source-block headings. **No tenant-specific label tables.** Brainstorm citation policy (single voice vs neutral source attribution vs persona toggle) before any code. Detail in FEEDBACK_TRACKER.
- **IDEA-015** — Guided Proxy Setup in visual Setup page. Separate Connection vs Proxy vs Backend Profile vs Advanced so report authors can configure UniBridge AI Proxy cleanly without editing JSON.
- **IDEA-016** — Lean proxy + dynamic profile registry. Proxy should route using external profile metadata and secrets, not tenant-specific code. Target low-code/no-code onboarding for new Databricks Genie spaces, supervisors, Azure OpenAI, AWS Bedrock, and future backends.
- **IDEA-011** — Scale multi-space from 4 to up to 10 with an "Additional Genie Spaces" picker. Cross-workspace already supported; current UX call is toggle + dropdown/stepper (1-9 additional, primary always fixed), plus a Fusion cost cap separate from the connection count. **Design discussion locked in FEEDBACK_TRACKER before code.**
- **BUG-004 + BUG-008 + BUG-007 + IDEA-003 + IDEA-004 + IDEA-007** — Header cleanup largely implemented in recent commits; tracker needs reconciliation after visual review.
- **IDEA-006** — Dynamic suggestions from Genie home `suggested_questions` payload.
- **IDEA-008** — Route Genie clarifying follow-ups into Chat tab follow-up suggestions (currently dropped on the floor by `stripClarifyingQuestions`).
- **IDEA-009** — Configurable AI Insights cache TTL (format-pane setting; default 30 min).
- **BUG-009** — Chat history save failure (Supervisor mode). Needs proxy logging first to disambiguate the three hypotheses.
- **BUG-002** — "Status 0" surfaced as a clearer "Proxy offline" message + auto health check on visual load (IDEA-001 + IDEA-002 grouped).

---

### ✅ Recently shipped

| Session | Date | What |
|---|---|---|
| 53 | 2026-05-02 | **Build unblock + doc-graph consolidation** — `settings.ts` shim restores compile after HEAD `10aff09` shipped imports for `VisualSettings` / `OperationalSettingsModel` that the file didn't export; `visual.tsx:346` `dataView` arg fix; `docs/FEEDBACK_BY_COPILOT.md` untracked after Copilot overwrote 1687-line Review #1 (recoverable from git at `10aff09`); `docs/AI_Gateway_Setup_test_SuperUser.md` + `docs/GATEWAY_MCP_GAP.md` merged into `docs/GATEWAY_MCP.md`; `docs/README.md` deleted (redundant with DOCUMENT_MAP). 25 → 23 tracked markdown files. CLAUDE.md test counts refreshed to Session 52 numbers. Commit `01be588`. |
| 52 | 2026-05-01 | **Codex Review #2 closures + R1/R2 renderer fixes + proxy ECONNRESET retry + ADR set** — every Critical/High Codex item that doesn't require a multi-day refactor closed; `promptRedaction.ts` (C3); `rendering/contentSanitizer.ts` (H1 partial); proxy `GET /admin/health-summary` (M1); proxy `// @ts-check` + JSDoc (M3 partial); `metricDirectionRules`/`insightsMetricDirections` cache parity (C1); length caps on prompt-affecting fields (C2); `scripts/release-check.ps1` single-command laptop=production gate; 6 ADRs in `docs/adr/`; live SWOT testing surfaced R1/R2 renderer fixes shipped same session. vitest 714/714 · proxy jest 112/112 · `.pbiviz` 286.5 KB. |
| 47 | 2026-04-27 | **Setup tab Step 5 "Advanced configuration"** — full in-visual exposure of all 70 operational fields previously only settable via PBIP `visual.json` literal Values. Six collapsible sub-sections (A AI behaviour · B Knowledge base · C Security & access · D Multi-space (dynamic 1-9 slots) · E Supervisor · F Developer surface). Header/Display + Theme stay in format pane per the agreed direction. Built across 7 incremental commits (47.1 scaffold → 47.7 docs/redeploy) on `feature/setup-advanced-fields`. Visual vitest 492/492 unchanged. .pbiviz 215.4 → 221.1 KB. |
| 46 | 2026-04-27 | **Generic-supervisor proxy + visual hardening + cost-route auth gap closed** — proxy stops baking demo profile names / schemas / history table into code (`schemaContext`, `syntheticIndicators`, `crossDomainNotes` now per-profile in config; `defaultSupervisorSpaces` falls back to all non-supervisor profiles); `<VisualErrorBoundary>` wraps `<App />` so render throws no longer blank the visual; `conversationMap` resets on connection-context change; `pruneInsightsCache()` on mount; 5-min poll ceiling + partial-answer banner; `cfg()` parse-fail fallback + 24h TTL on conversationMap; **BUG-015**: rate limiter + sharedKey middleware extended to `/supervisor` `/confidence` `/openai` `/bedrock` (previously open even with sharedKey set); supervisor stagger 350ms→800ms; `scrubInternalJargon` post-processor over BUG-013 prompt rules. visual vitest 492/492 · proxy jest 78/78. |
| 45 | 2026-04-27 | **Chat respects chart-type intent** — `detectViewIntent` parses the user's question for explicit chart/view cues ("bar chart of sales by region", "pie of profit", "show as table"). When the requested view is available the chat answer renders directly in that view + chart type, skipping the auto-default. 18 new vitest cases. visual vitest 492/492. |
| 44 | 2026-04-27 | **Progress widget polish** — auto-collapse on completion (failed runs stay expanded), 22 px circular chevron toggle (rotates 180° on toggle), `ProgressStep.subLabel` for live Genie sub-status in muted parens after the polished verb. New `scripts/Check-Credentials.ps1` to scan tracked PBI files for PAT-shaped strings before push. |
| 43 | 2026-04-27 | **IDEA-009 + BUG-009 ✅ shipped** — configurable AI Insights cache TTL (0/5/15/30/60/120 min) threaded through readInsightsCache + writeInsightsCache + pruneInsightsCache. Supervisor history saves now fall back to the default profile's warehouseId via new `pickHistoryProfile` helper; proxy logs detailed entry / OK / FAILED audit lines. visual vitest 474/474 · proxy jest 78/78. |
| 42 | 2026-04-27 | **IDEA-008 + IDEA-006 ✅ shipped** — clarifying questions stripped from Insights narrative are now routed to a "💬 Continue in Chat" chip strip + Chat answers extract trailing clarifiers as clickable suggested actions. `/assistant/home` surfaces per-profile `suggestedQuestions` from config.json. visual vitest 469/469. |
| 41 | 2026-04-27 | **IDEA-016 phase 2** — generic env-var profile loader (`PROXY_PROFILE_<NAME>_<FIELD>` convention). Layers per-field with config.json profiles (env wins). 7 new jest cases. proxy jest 77/77. |
| 40 | 2026-04-27 | **"Address everything" sweep — Waves 1-5** — IDEA-015 follow-ups (authMode in /health, draft-driven test buttons, "how to start proxy" help), IDEA-004 simplified landing (hero removed), IDEA-011 multi-space picker (1-9 additional, 10 total), IDEA-016 read-through `profileRegistry` scaffolding, Gateway MCP gap doc. Visual vitest 464/464 · proxy jest 70/70. |
| 39 | 2026-04-27 | **BUG-002 ✅ FIXED + IDEA-015 partial** — `GenieClient.checkProxyHealth` + auto-running ProxyStatusBanner at the top of Setup (green/red/amber/neutral). Authors see "Proxy offline" the moment it happens. vitest 464/464. |
| 38 | 2026-04-27 | **IDEA-018 shipped** — per-mode demo pages in `DwD_PBI_Demo` (Proxy · Single, Proxy · Multi-Space, Proxy · Supervisor, Direct, Gateway-WIP, Overview). Direct + Gateway commit blank credentials by design. |
| 37 | 2026-04-27 | **BUG-013 + IDEA-020 ✅ CLOSED** — proxy restarted; live NDJSON smoke against real Databricks fan-out (4 helpers) PASSED with no "Genie space" wording in the synthesised answer. End-to-end invariants verified. |
| 36 | 2026-04-27 | **IDEA-020 Phase 5 shipped** — proxy `/supervisor/conversations/start-stream` NDJSON endpoint + `GenieClient.startSupervisorStream` + per-helper chips wired into the chat ProgressIndicator. Graceful fallback to non-streaming flow on older proxies. proxy jest 68/68. |
| 35 | 2026-04-27 | **BUG-013 ✅ FIXED + IDEA-020 Phase 4** — profiles in `proxy/config.json` may declare friendly `displayName` + `dataDomain`; `/assistant/profiles` surfaces them; supervisor synthesis prompt + source-block headings rewritten to use display names; visual SetupPanel dropdown shows display names. Generic only — no tenant-specific tables. proxy jest 65/65. |
| 34 | 2026-04-27 | **IDEA-020 Phase 1+2+3 shipped** — `progressVocab.ts` (friendly text dictionary) + `<ProgressIndicator>` (animated glyph, collapsible step list, sweep bar) wired across AI Insights + Chat + Fusion. Legacy spinners + ~80 lines of dead LESS removed. vitest 459/459. |
| 33 | 2026-04-27 | **IDEA-017 shipped (code)** — `connectionMatrix.ts` + 4-step `SetupEditFlow` (Transport → Backend → Details → Validate) replacing flat form. 37 new matrix tests. vitest 403/403. Pending live-test in PBI Desktop. |
| 32 | 2026-04-27 | **Setup persistence fix (BUG-014)** — operational groups (Connection, MultiSpace, Supervisor, etc.) restored to `GenieSettingsCard.groups[]` with `visible = false` so the formatting service walks them and persisted values actually round-trip. SetupPanel state also lifted to App so Dev-Tools tab switches don't wipe in-progress edits. |
| 31 | 2026-04-27 | **Brand + setup direction** — renamed user-facing product to UniBridge AI, configured PBIP visual instances, added proxy profile discovery; captured low-code/no-code proxy roadmap. |
| 30 | 2026-04-27 | **IDEA-014** — SetupPanel validation flow: added "Test Question" end-to-end Genie start/poll check plus inline results. |
| 29 | 2026-04-27 | **BUG-005** (Trend pill light-theme styles) + **IDEA-013** (Profile discovery in SetupPanel). |
| 28 | 2026-04-26 | **IDEA-012** — Functional in-visual Setup form + Decluttered format pane (Appearance & Header only). |
| 26 | 2026-04-26 | BUG-001 (Copy button on partial content) + BUG-006 (suppress stale confidence indicator after FAILED). |
| 25 | 2026-04-26 | LLM onboarding scripts (`scripts/llm_onboard.py` + `scripts/llm_wrapup.py`) with `.dwd-session.state.json` crash detection. |
| 24 | 2026-04-26 | Direct mode revival (BUG-012) — true browser → Databricks with PAT for dev/lower envs. Node version sharpened (IDEA-010). |
| 23 | 2026-04-26 | BUG-003 prompt leak fix (proxy-side `normalizeGenieResponse`), BUG-010 clarifier strip, BUG-011 AI Insights cache (memory + localStorage, 30-min TTL). |
| 22 | 2026-04-25 | Discovery audit — 9 bugs + 7 ideas catalogued in FEEDBACK_TRACKER, no code changes. |
| 21 | 2026-04-25 | `build.ps1` automated build script with Node 20 PATH prepend. |

---

### 🌐 Strategic / longer-horizon

See [auto-memory `roadmap_architecture.md`](C:\Users\rajes\.claude\projects\d--Working-Folder-Projects-DwD-AI-Assistant-for-PBI\memory\roadmap_architecture.md) for the full distribution + production-readiness plan. Highlights:

- Sprint 1 (CI Foundation) — GitHub Actions: lint + tsc + vitest + proxy jest + package build per PR. Branch protection. **Not started.**
- Sprint 2 (Module Split) — `visual.tsx` (2200+ lines) → `core/` + `features/` + `shell/pbi/`. Unlocks parallel dev + future shells (web component, browser extension, portal).
- Sprint 3 (Release Process) — semver + staging proxy deploy on merge.
- Sprint 4 (Onboarding) — CONTRIBUTING.md, ADRs.

---

### 📋 Test counts (last green)

- vitest: **741/741** (Session 53 close-out re-run — build unblock + doc consolidation verified green)
- proxy jest: **112/112**
- tsc / eslint: clean (visual + proxy)
- `.\build.ps1`: PASS — `.pbiviz` 288.7 KB (under 350 KB cap)

_Last updated: Session 53 close-out (2026-05-02) — fresh build deployed to PBI/DwD_PBI_Demo.Report sandbox._

---

### 📐 IDEA-038 — Setup tab cockpit refactor (Session 50 spec)

**Premise:** Today's `setupStep5.tsx` (~2300 lines) clusters Insights + Chat + generic infra in one form. Conditional visibility (`mode === "preset"`, "no effect in chatOnly", etc.) makes it a cockpit. With IDEA-037 phases 1-4 landed, Section A alone now hosts authoring mode radio + Domain + Custom Sections + Hybrid Preview + AI-Assist panel + legacy prompt + cache TTL + refresh — too dense. Author feedback: *"like an aeroplane cockpit... let's keep all configuration separate, remove dependencies between AI Insights and Chat... two engines separate."*

**Three architectural separations:**

#### 1. Generic-vs-feature settings — split into two homes

| Home | Settings (proposed) |
|---|---|
| **Power BI format pane** (host-managed infra) | `connectionMode`, `apiBaseUrl`, `host`, `assistantProfile`, `token`, `spaceId`, `warehouseId`, `proxyKey`, `authMode`, `ucRowFiltersEnforced`, `ucColumnMasksEnforced`, `headerTitle`, `headerSubtitle`, `darkMode`, `themeName`, `useReportTheme`, `uiScale`, `compactMode`, `showSetupAccess`, `devMode`, `showSql`, `showTrace`, `showGuidedFilters`, `allowReportActions`, `enabledFeatures` (top-level gate) |
| **In-visual Setup tab** (feature-specific authoring) | Everything else — split per-feature below |

#### 2. Feature-gated Setup tabs (driven by `enabledFeatures`)

```
enabledFeatures === "both"       → Setup shows two sub-tabs: [AI Insights] [Chat]
enabledFeatures === "insightsOnly" → Setup shows single tab "AI Insights Setup"
enabledFeatures === "chatOnly"   → Setup shows single tab "Chat Setup"
```

#### 3. Zero coupling between AI Insights and Chat (each gets own copies)

| AI Insights Setup | Chat Setup |
|---|---|
| `insightsAuthoringMode` | (n/a) |
| `insightsDomain` | (n/a) |
| `insightsCustomSections` | (n/a) |
| `insightsPrompt` (advanced override) | (n/a) |
| `insightsCacheTtlMinutes` | (n/a) |
| `insightsRefreshTrigger` | (n/a) |
| `insightsDomainGuidance` (own copy) | `chatDomainGuidance` (own copy) |
| `insightsGenieFields` (own copy) | `chatGenieFields` (own copy) |
| `insightsSendContext` (own copy) | `chatSendContext` (own copy) |
| `insightsKb*` (own copies of 4 KB toggles) | `chatKb*` (own copies of 4 KB toggles) |
| (n/a) | `multiSpaceEnabled`, `multiSpaceCount`, `space2*` … `space9*` |
| (n/a) | `supervisorEndpoint`, `supervisorAgentName`, supervisor cross-domain notes |
| (n/a) | Section G — Genie space sync (Load / Diff / Push) |
| (n/a) | History persistence (`chatHistoryTable`) |

#### Phase plan (~7-9 days, ship-as-you-go)

| Phase | Scope | Effort |
|---|---|---|
| **49.21** | Architecture spike — taxonomy doc + skeleton files. NO logic changes. | 0.5 day |
| **49.22** | Settings model duplication + migration logic. New `insights*`/`chat*` field copies in `GenieVisualSettings`, capabilities.json, format pane, SetupDraft. On first read, populate both copies from legacy single field. | 1 day |
| **49.23** | Format pane reshuffle — generic infra fields move to format pane; Setup tab metadata stops covering them. | 1 day |
| **49.24** | Setup shell + tab split — new `setupShell.tsx` renders 1 or 2 sub-tabs based on `enabledFeatures`. Each sub-tab renders a placeholder module. | 1 day |
| **49.25** | AI Insights Setup module — vertical guided flow with all IDEA-037 components migrated in. | 1 day |
| **49.26** | Chat Setup module — multi-space, supervisor, Genie sync, history. | 1 day |
| **49.27** | runInsights / runAssistant rewiring — read scoped settings (`insights*` vs `chat*`). Cache keys updated. | 0.5 day |
| **49.28** | Test rewrites — STEP5_FIELDS metadata refactor, validator updates, smoke-test migration logic. | 1 day |
| **49.29** | Documentation pass — HANDOVER, popovers, agent guides. | 0.5 day |

**Optional shared "Global Context" mini-tab:** for authors who don't need divergent settings between Insights and Chat, a single "Global Domain Context" paragraph that both surfaces use as preamble. Each surface still has its own override fields that take precedence. Removes ~80% of duplication for the common case while preserving the no-coupling invariant for the 20% who need it.


---

## Part 2 — Solution Blueprint v1 (Original)

*Source: `docs/SOLUTION_BLUEPRINT_V1.md` — original title: "Solution Blueprint v1".*

## Solution Blueprint v1

Last updated: 2026-04-21
Companion to: `docs/archive/MICROSOFT_FIRST_WHITEBOARD_REFERENCE.md` (archived historical reference)
Status: Architecture reference — MVP visual and proxy are working, targeting demo polish

### Implementation Status

The following components from this blueprint have been implemented:

| Component | Status | Notes |
|---|---|---|
| Power BI custom visual | ✅ Working | React 19 + TypeScript, 82 KB packaged |
| Databricks Genie integration | ✅ Working | Start conversation, poll, parse response |
| Local proxy / orchestrator | ✅ Working | `proxy/server.js` on 127.0.0.1:8787 |
| Query result enrichment | ✅ Working | Proxy fetches and inlines table data |
| Named profile routing | ✅ Working | `config.json` supports multiple profiles |
| Feedback capture | ✅ Working | Proxy-side JSONL logging |
| Dark theme | ✅ Working | Full visual coverage |
| Mandatory scope filter injection | ✅ Working | `buildMandatoryScope()` emits `## ACTIVE FILTERS (MANDATORY SCOPE)` block prepended to every prompt |
| Progressive 6-stage AI Insights | ✅ Working | `buildInsightsStagePrompts()` → HEADLINE / KPI / TRENDS / DRIVERS / RISKS / ACTIONS, sequential in `runInsights` |
| Security posture (opt-in) | ✅ Working | Format pane: scope-only (default) / RLS-aware / OLS-aware / RLS+OLS; badge `🛡` adapts |
| UC row-filter & column-mask guidance | ✅ Working | Author-configurable hints emitted into scope block when enabled |
| Auth mode toggle | ✅ Working | PAT (default) / OBO guidance surfaced via `capabilities.json → objects.security` |
| Microsoft Entra ID auth | 🔜 Planned | `@azure/identity` scaffolded, OBO wiring not yet live |
| Azure-hosted proxy | 🔜 Planned | Currently localhost only |
| Multi-space routing | 🔜 Planned | Infrastructure exists via profiles |
| Supervisor Agent | 📋 Future | Architecture defined, not implemented |
| Power BI certified visual | 📋 Future | Pending marketplace submission |
| Token rotation (Managed Identity / SP OAuth) | 📋 Future | Azure Managed Identity or Service Principal OAuth as default auth; PAT remains fallback. Planned post-MVP once OBO wiring is live. |
| Anonymous usage telemetry | 📋 Future | Counter-only metrics (questions asked, response times, roles used) — no PII. Architecture TBD; opt-in by default. |
| Localisation (i18n) | 📋 Future | All UI strings currently hardcoded English. Planned for multi-market expansion; no framework selected. |

### Purpose

This document translates the broader whiteboard reference into a more executable solution blueprint.

Current scope lock:

- Azure-only solution
- Azure Databricks only
- Azure-hosted application and control plane only
- Power BI / Fabric remains in scope as the analytics and report layer
- AWS and GCP patterns are out of scope

Use this file when we need to discuss:

- The target architecture
- Security and identity flow
- Component responsibilities
- Delivery options
- Phase-by-phase scope
- How the design maps to your business priorities

This is still not a coding specification. It is the architecture bridge between research and implementation.

### One-Line Target

Build an Azure-only, Entra-secured analytics copilot that embeds or integrates with Power BI, uses Azure Databricks as the governed semantic and agent backbone, and enforces policy through an Azure-hosted proxy or orchestrator.

### Vision

The product should feel like:

- A Databricks-grade conversational analytics assistant
- A Power BI-native interactive experience
- A governed enterprise decision layer

It should not be:

- A prompt wrapper around raw tables
- A direct-browser integration that stores secrets in the report
- A loose BI chatbot that ignores semantic contracts

### Out of Scope

For this blueprint version, exclude:

- AWS Databricks deployment paths
- GCP Databricks deployment paths
- Multi-cloud orchestrator design
- Non-Azure hosting targets
- Cloud-agnostic abstraction work that delays the Azure-first foundation

### Design Goals

#### Primary goals

- Maximize security
- Maximize usability
- Maximize portability across environments
- Maximize answer quality and KPI correctness
- Minimize duplicated business logic

#### Operating goals

- Respect Power BI RLS and OLS
- Respect Databricks RBAC and ABAC
- Preserve a single source of truth for business logic
- Support domain-based scale across multiple Genie spaces
- Enable interactive report workflows
- Create a foundation for decision intelligence, not only Q&A

### Target Solution Shape

Recommended long-term target:

```text
Microsoft Entra ID
    |
    v
Azure-hosted enterprise shell app
    |
    +----------------------+
    |                      |
    v                      v
Power BI embedded      Assistant experience
report canvas          (chat + actions + guided analytics)
    |                      |
    |                      v
    |               Azure API ingress
    |                      |
    |                      v
    |               Secure proxy / orchestrator
    |                      |
    |        +-------------+-------------+
    |        |             |             |
    |        v             v             v
    |   Policy engine  Telemetry    Routing layer
    |                      |
    +----------------------+----------------------+
                           |
                           v
                    Azure Databricks
                           |
        +------------------+------------------+
        |                  |                  |
        v                  v                  v
   Genie spaces      Supervisor Agent    UC functions / SQL
        |                  |                  |
        +------------------+------------------+
                           |
                           v
                    Unity Catalog assets
                    metric views / governed views
```

### Recommended Delivery Model

Only Azure-hosted delivery models are considered valid target architectures in this blueprint.

### Preferred model: Embedded enterprise application

This is the strongest design for your goals.

Why:

- Identity is easier to control
- Security policies are easier to enforce
- Report interactions are richer
- Bookmarks and report-state changes are easier to manage
- Azure services can own routing, audit, logging, and approvals

Recommended Azure stack:

- `Azure App Service` or `Azure Container Apps`
- `Microsoft Entra ID`
- `Power BI Embedded / Fabric capacity`
- `Azure API Management` optionally in front of the assistant API
- `Azure Key Vault`
- `Azure Application Insights`
- `Azure Databricks`

### Transitional model: Organizational Power BI visual

This remains useful for:

- Internal pilot rollout
- Rapid testing with report authors
- Proving UX direction before full embedded app investment

This should not be treated as the final security boundary.

### Component Responsibilities

### 1. Microsoft Entra ID

Responsibilities:

- User authentication
- Group membership
- Application access control
- Audit identity anchor

Should decide:

- Who the user is
- What high-level organizational identity they belong to

Should not decide alone:

- Which rows in Databricks they may query
- Which Genie spaces they may access
- Which KPI formulas exist

### 2. Power BI / Fabric

Responsibilities:

- Report canvas
- Premium/Fabric capacity execution
- Viewer experience
- RLS and OLS for Power BI semantic model
- Bookmarks, persistent filters, and report navigation

Best use:

- Highly interactive analytics UI
- Drill paths and curated business views
- Executive-friendly presentation layer

Important limitation:

- Power BI security alone does not secure Databricks assistant queries

### 3. Azure-hosted proxy or orchestrator

Responsibilities:

- Secure ingress for assistant traffic
- Token and credential handling
- Session management
- Policy enforcement
- Domain routing
- Audit logging
- Feedback capture
- Confidence and trace controls

This is the control plane of the solution.

### 4. Azure Databricks

Responsibilities:

- Semantic source of truth
- Governed KPI definitions
- Genie spaces
- Agent orchestration and tools
- Unity Catalog access control
- Row filters and column masks
- ABAC and RBAC enforcement

This is the data intelligence backbone of the solution.

### 5. Genie spaces

Responsibilities:

- Domain-specific conversational analytics
- Natural language to SQL over governed data
- Knowledge-store context
- Example SQL and business guidance

Best use:

- Focused domain chat
- Structured analysis
- Natural-language exploration tied to approved datasets

### 6. Supervisor Agent or custom orchestrator

Responsibilities:

- Route across multiple Genie spaces
- Mix structured and unstructured reasoning
- Call functions and tools
- Support more advanced decision workflows

Best use:

- Multi-domain questions
- Decision intelligence
- Composite flows such as "find issue, explain it, suggest action"

### Security Blueprint

Security should be designed as a layered control system.

### Security Layer 1: Identity

Use:

- Microsoft Entra ID for application sign-in
- Clear mapping between user, group, persona, and region/domain

Controls:

- App access
- Power BI app/report access
- Base organizational entitlement

### Security Layer 2: Power BI

Use:

- RLS for report-level segmentation
- OLS for hiding sensitive columns/tables
- Workspace/app membership and permissions

Controls:

- What the user sees in the report
- Which report states they can interact with

Important rule:

- Do not assume Power BI RLS is enough for Databricks assistant traffic

### Security Layer 3: Databricks

Use:

- Unity Catalog privileges
- Workspace bindings
- ABAC using governed tags
- Row filters
- Column masks
- Genie space ACLs
- Warehouse access

Controls:

- What the assistant can query
- Which domains the user can reach
- Which fields are masked or redacted

### Security Layer 4: Proxy / Orchestrator

Use:

- Route validation
- Tool allowlists
- Domain and persona enforcement
- Query pattern restrictions
- Output redaction
- Telemetry and evidence

Controls:

- Which spaces can be queried
- Which tools can be invoked
- Which actions can be triggered
- Whether raw SQL is shown
- Whether data export is allowed

### Security Layer 5: Semantic design

Use:

- Metric views or governed views
- Approved grain logic
- Canonical KPI definitions
- Synonym libraries
- Reusable business vocabulary

Controls:

- Whether responses are mathematically and semantically trustworthy

### Identity and Authorization Flows

### Flow A: Recommended internal enterprise flow

```text
User signs in with Entra ID
    ->
Shell app identifies user and roles
    ->
Power BI report is embedded with proper access model
    ->
Assistant request goes to Azure proxy
    ->
Proxy maps user -> persona -> domain permissions
    ->
Proxy calls Azure Databricks using OAuth / OBO / managed auth pattern
    ->
Databricks enforces UC permissions, filters, masks, and Genie access
    ->
Response returns with policy-aware formatting
```

### Flow B: Transitional visual-based flow

```text
User opens report
    ->
Organizational visual loads
    ->
Visual sends assistant request to secure Azure proxy
    ->
Proxy determines user context from signed-in environment and app-side policy
    ->
Proxy routes to Azure Databricks
    ->
Response returns to visual
```

Important note:

- In the transitional model, the proxy still needs to own policy and auth decisions.
- The visual should not be the primary trust anchor.

### Semantic Blueprint

This area directly supports your highest-value priorities.

### Semantic target state

```text
Raw / operational tables
    ->
Conformed business views
    ->
Governed KPI layer
    ->
Metric views or aggregate-safe semantic views
    ->
Genie spaces + Power BI semantic model alignment
```

### Semantic rules

- KPI formulas are authored once
- Grain is explicit
- Weighted aggregations are enforced in the semantic layer
- Time logic is canonical
- Synonyms and multilingual labels are curated
- Unsafe raw columns are not exposed directly where avoidable

### Why this matters for your priorities

This is where we solve:

- Wrong aggregation risk
- Weighted average errors
- AOP misuse at wrong grain
- Naming inconsistency
- SQL drift across teams
- Misinterpretation by both users and AI

### Power BI Interactivity Blueprint

### Interaction modes to support

#### Mode 1: Read report context

The assistant should:

- Read current filters
- Read current selection context
- Read visible dimensions/measures bound to it

#### Mode 2: Drive supported report actions

The assistant should be able to:

- Apply approved filters
- Trigger drill-oriented views
- Apply bookmarks
- Navigate to curated report states

#### Mode 3: Render assistant-owned visuals

The assistant should render its own:

- KPI cards
- Tables
- Trend charts
- Contribution charts
- Driver ranking charts
- Narrative summaries

#### Mode 4: Guided analytics

The assistant should guide the user through:

- Root cause flow
- Variance breakdown flow
- Trend investigation flow
- Decision playbooks

### Practical recommendation on "changing visuals"

Use two controlled approaches:

1. Change the assistant's own output visualizations dynamically
2. Change the Power BI report state through supported interactions such as filters and bookmarks

Avoid assuming:

- Runtime creation or arbitrary mutation of native Power BI visuals from inside the assistant

### Multi-Space Blueprint

### Domain model

Recommended domain split:

- Commercial / Sales
- Supply chain
- OTIF / Fill Rate / Service
- Returns / quality
- Finance / AOP / target management
- Policy / SOP / documentation in future phases

Each domain should have:

- A Genie space
- Domain glossary
- Example SQL
- Curated semantic assets
- Trusted rules and joins

### Routing model

#### Stage 1

- Explicit space selection
- One report or one assistant page points to one domain

#### Stage 2

- Domain hints and chips
- Automatic routing based on question type and current report context

#### Stage 3

- Supervisor Agent or custom orchestrator routes across multiple domains
- User sees one unified assistant

### Recommendation

Do not expose raw `spaceId` thinking to end users in the final design.

Prefer:

- Unified assistant
- Hidden routing
- Optional domain pinning for expert users

### Mapping to Your Priority Model

### A. Accuracy and Governance

Primary solution controls:

- Governed KPI layer
- Metric views / governed views
- Databricks semantic contracts
- Trusted SQL examples
- Proxy policy restrictions

Priority level:

- Highest

Phase ownership:

- Phase 0 and Phase 1

### B. Business Alignment and Semantic Layer

Primary solution controls:

- Business glossary
- Synonyms
- Multilingual business labels
- Domain instructions
- Reusable KPI library

Priority level:

- Highest

Phase ownership:

- Phase 0 and Phase 1

### C. Performance and Query Optimization

Primary solution controls:

- Pre-modeled semantic layer
- Reduced join complexity
- Metric views
- Cache-friendly patterns
- Domain routing

Priority level:

- High

Phase ownership:

- Phase 1 and Phase 2

### D. Genie for Power BI — Accuracy

Primary solution controls:

- Curated Genie spaces
- Example SQL
- Trusted assets
- Domain-specific instructions
- Controlled routing

Priority level:

- High

Phase ownership:

- Phase 1 and Phase 2

### E. Advanced Analytics Enablement

Primary solution controls:

- Semantic inputs with correct ratios and grain
- Reusable analytical functions
- Structured outputs

Priority level:

- Medium-high

Phase ownership:

- Phase 3 and Phase 4

### F. Decision Intelligence

Primary solution controls:

- Multi-step orchestration
- Driver analysis templates
- Decision workflows
- Recommended action patterns

Priority level:

- Strategic

Phase ownership:

- Phase 4 and Phase 5

### G. Reusability and Scalability

Primary solution controls:

- Domain modularity
- Shared policy layer
- Shared semantic contracts
- Shared identity model
- Centralized proxy/orchestrator

Priority level:

- High

Phase ownership:

- All phases

### Mapping to Your Chat Mode Requirements

### Strong fit in early phases

- Natural language querying
- Time filters and grouping
- KPI comparisons
- Variance analysis
- Trend analysis
- Explain metric meaning
- Summaries and narrative output
- Tabular results
- Follow-up context retention

### Fit after interactivity work

- Filter and drill actions
- Guided report navigation
- Output visual switching
- Comparison views
- Contextual report-state changes

### Fit after orchestration work

- Root cause analysis
- Driver ranking
- Multi-step chained analysis
- Composite questions across domains
- Data + document fusion
- Decision-ready recommendations

### Partial or caution areas

- Forecasting
- Sensitivity analysis
- Anomaly detection
- Correlation reasoning

These are feasible, but they should not rely on raw LLM behavior alone. They need:

- Governed data inputs
- Reusable functions or templates
- Explainable analytical logic

### Phase Plan

### Phase 0: Architecture Lock

Outputs:

- Security model
- Delivery model
- KPI contract inventory
- Access-control matrix
- Domain map

Exit criteria:

- Stakeholders agree on architecture before code expansion

### Phase 1: Semantic and Governance Foundation

Outputs:

- Governed views or metric views
- Business glossary
- Domain-specific Genie spaces
- Initial row filters and masks
- Policy matrix

Primary value:

- Solves A and B

### Phase 2: Secure Integration Layer

Outputs:

- Azure-hosted production proxy/orchestrator
- OAuth-first auth model
- Audit trail
- Feedback capture
- Policy-based routing

Primary value:

- Makes the solution enterprise-safe and portable

### Phase 3: Interactive Experience

Outputs:

- Assistant-driven filtering
- Bookmark workflows
- Drill-aware UX
- Assistant-owned charts and views
- Better executive and analyst modes

Primary value:

- Makes the solution usable and compelling

### Phase 4: Multi-Space Intelligence

Outputs:

- Supervisor Agent or custom orchestrator
- Multi-domain routing
- Confidence and trace model
- Decision templates

Primary value:

- Expands from domain chat to enterprise copilot

### Phase 5: Decision Intelligence and Knowledge Fusion

Outputs:

- Data + document reasoning
- Policy-aware explanations
- Recommendations and action prioritization
- Guided decision flows

Primary value:

- Reaches your target zone

### MVP Recommendation

The MVP should not try to do everything.

Recommended MVP:

- One Azure-only secure integration path
- One or two core domains only
- Strong semantic governance
- Curated Genie spaces
- Secure Azure proxy
- Assistant-owned output views
- Power BI context awareness
- Limited, safe report interactions

MVP should prove:

- Correctness
- Security
- Usability
- Portability

It does not need to prove:

- Full decision intelligence
- Full multi-domain orchestration
- Full document fusion

### Architecture Decision Points

These are the decisions we should lock before coding.

1. Delivery shell
- `Embedded app` or `organizational visual first`

2. Databricks auth model
- `OBO`, `OAuth service principal`, or staged hybrid

3. Semantic contract approach
- `Metric views first` or `governed SQL views first`

4. Routing approach
- `Single-domain MVP`, `multi-space explicit`, or `supervisor from day one`

5. Report interaction approach
- `Read-only context`, `filter-driven`, or `bookmark-driven`

6. Export and diagnostics policy
- Who can see SQL, trace, downloads, and row detail

### Architecture Risks

### Risk 1: Overloading the visual with responsibilities

Mitigation:

- Keep security and routing server-side

### Risk 2: Treating report filters as data security

Mitigation:

- Enforce security again in Azure Databricks and proxy policy

### Risk 3: Weak semantic design

Mitigation:

- Make semantic contracts phase-one work, not phase-later work

### Risk 4: Trying to match native Genie Agent mode exactly

Mitigation:

- Build for governed excellence and interactivity, not pixel-perfect parity with unavailable APIs

### Risk 5: Doing too much in MVP

Mitigation:

- Start with correctness and control

### Whiteboarding Session Agenda

Recommended order for future workshops:

1. Confirm the delivery shell
2. Confirm the security model
3. Confirm the semantic foundation pattern
4. Confirm domain boundaries
5. Confirm interaction contract
6. Confirm MVP scope
7. Confirm phase roadmap

### Working Recommendation

If we had to choose today, the best architecture recommendation is:

- Long-term target: `Azure-hosted embedded app + Power BI embedded + Azure Databricks proxy/orchestrator`
- Transitional path: `organizational visual + secure Azure proxy`
- Semantic foundation: `governed views or metric views aligned across Power BI and Genie`
- Security posture: `Entra + Power BI RLS/OLS + Databricks RBAC/ABAC + row filters/masks + proxy policy`
- Intelligence roadmap: `single-domain trust first, multi-space orchestration second, decision intelligence third`

### Companion References

- [docs/archive/MICROSOFT_FIRST_WHITEBOARD_REFERENCE.md](docs/archive/MICROSOFT_FIRST_WHITEBOARD_REFERENCE.md) (archived)
- [HANDOVER.md](HANDOVER.md)

### Final Blueprint Statement

The right foundation is not "build a chatbot in Power BI."

The right foundation is:

Build a governed Azure-only decision layer where Power BI is the interactive business surface, Azure Databricks is the semantic and reasoning engine, and Azure-hosted services enforce identity, policy, routing, and trust.


---

## Part 3 — Wave 32 — Onboarding Wizard + Recipe Library + Whole-Config Test + Authoring Mode UX

*Source: `docs/WAVE_32_SPEC.md` — original title: "Wave 32 — Onboarding Wizard + Recipe Library + Whole-Config Test + Authoring Mode UX".*

## Wave 32 — Onboarding Wizard + Recipe Library + Whole-Config Test + Authoring Mode UX

> Implementation spec compiled from beast-mode investigation + live UX brainstorm. Estimated total: **7.5 dev-days** + **1 day Authoring Mode redesign** = **8.5 dev-days** (single dev, no parallelism). Add 1 day buffer → plan **9.5 days**.
>
> **Naming note:** the Authoring Mode UX redesign work targets the AI Insights authoring cluster which lives in **Section A** of the Setup tab (Authoring Mode + Analytics Domain + Custom AI Insights Sections JSON). Earlier drafts called this "Section B" — that's the Knowledge Base toggles, a separate concern. All Wave 32 references below use the corrected Section A label.

---

### Why this wave

The user feedback is direct: the visual has many features but discoverability is weak. A colleague picking it up cold would struggle. Wave 32 closes that gap with three additive shipments — none of them break existing deployments.

---

### 1. First-Time Wizard

#### Files
- **Create** `genieChatVisual/src/setupWizard.tsx` (~480 LOC)
- **Create** `genieChatVisual/src/setupWizard.test.tsx` (~180 LOC)
- **Modify** `genieChatVisual/src/visual.tsx` (~40 LOC delta around line 1078 `isConfigured` and the tab-render switch near 2671)
- **Modify** `genieChatVisual/style/visual.less` (~80 LOC for card grid + step rail)

#### Component shape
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

#### Gating
Show wizard when `!isConfigured && !settings.wizardDismissed && activeGenieConfig?.spaceId == null`. Render in place of the Setup tab content (same parent container, NOT a modal — Power BI sandbox sizing is unreliable for overlays).

#### Tests (vitest)
- `wizard.gating.test.tsx` (5 cases): zero-config shows; partial-config skips to Setup; dismissed flag respected; multi-space configured skips; theme-only changes don't trigger
- `wizard.state.test.tsx` (8 cases): backend selection; field validation per backend; Validate red→amber→green transitions; Skip path; Done primes example question

#### Risk
Behavior-changing (changes first-paint UX for new visuals). Mitigation: dismiss flag persists in `settings.advanced.wizardDismissed: boolean`.

#### Acceptance
Drop visual on blank canvas → wizard appears in <1s. Pick Proxy Genie → 3 fields → Validate shows two greens → Done → Chat tab active with placeholder *"Try: What were total sales last quarter?"*. Existing configured visuals never see the wizard.

---

### 2. Recipe Library

#### Files
- **Create** `genieChatVisual/src/recipes/index.ts` (~60 LOC barrel + types)
- **Create** `genieChatVisual/src/recipes/presets.json` (~220 LOC for 6 presets)
- **Create** `genieChatVisual/src/recipes/recipes.test.ts` (~90 LOC)
- **Modify** `genieChatVisual/src/visual.tsx` Setup tab Section 0 (~120 LOC for picker UI + apply handler)

#### Integration
New collapsible row inside existing **Section 0 (Quick Start)**, not a new section. Single `<select>` + "Apply preset" button + "Preview JSON" disclosure. Sits **above** the existing "Reset to defaults" button. Apply path reuses the same `host.persistProperties` write the wizard uses; preset values overlay onto current settings (does NOT clear unrelated keys like Appearance/Header — that's what Reset is for). Show diff preview before commit.

#### Preset shape
```ts
{ id, label, description, requiresFields: string[], settings: DeepPartial<VisualSettings> }
```
6 presets per spec; secrets (token, hostUrl) listed in `requiresFields` are never baked in — UI prompts post-apply.

#### Presets to ship
1. Single Genie + Proxy (dev)
2. Single Genie + Direct (lab)
3. Multi-space sync (3 domains)
4. Supervisor + 4 spaces (executive)
5. Azure OpenAI starter
6. Bedrock starter

#### Tests (vitest)
- `recipes.shape.test.ts`: schema validation; all 6 presets parse; no preset contains a secret-like key
- `recipes.apply.test.ts`: apply preserves Appearance; overlay merges deep; requiresFields surface in UI prompt list

#### Risk
Additive. Reset behavior unchanged.

#### Acceptance
Pick "Multi-space sync (3 domains)" → preview shows 3 space slots populated → Apply → Setup re-renders with 3 space cards visible → token field still empty with red badge → fill token → Validate works.

#### Parameterized presets (added per live UX feedback)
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

### 3. One-Click "Test my whole config"

#### Files
- **Modify** `genieChatVisual/src/visual.tsx` — extract orchestrator `runFullDiagnostic()` near line 3823 alongside existing checks (~140 LOC); add footer button + results drawer (~80 LOC)
- **Create** `genieChatVisual/src/diagnostic.test.ts` (~70 LOC)

#### Orchestrator
Sequential `Promise` chain (NOT parallel — proxy rate limits): `connectivity` → `testQuestion` → `runInsightsStage('overview')`. Each step records `{ name, status: 'pending'|'pass'|'fail', ms, detail }`. Total budget cap at 30s; per-step soft-cap at 12s with abort. Reuses existing `runConnectivityCheck`, `runTestQuestion`, and the insights pipeline (call `runInsights(['overview'])` directly, bypassing cache via a `force: true` flag — small additive flag on existing function).

#### UI placement
Setup tab footer next to existing "Test connection" / "Test question" buttons (not top bar — keeps progressive disclosure intact). Results render inline as a 3-row checklist with timing chips; failures expose a "Copy diagnostic" button (sanitized — no token, host masked to `***.cloud.databricks.com`).

#### Tests (vitest)
- `diagnostic.orchestration.test.ts` (5 cases): all-pass path; abort on connectivity fail (skip downstream); per-step timeout; result shape; sanitization of detail strings

#### Risk
Additive — new button, no change to existing paths. Insights `force` flag is additive default-false.

#### Acceptance
Click "Test my whole config" → 3 rows animate from spinner → green/red within 30s → timing visible (e.g. *"Connectivity 240ms · Question 1.8s · Insights 4.2s"*) → failure row expandable with redacted detail.

---

### 4. Authoring Mode mode-aware progressive disclosure

#### Why
Live user feedback (May 2026): the Authoring Mode dropdown is at the top, but every control below stays visible regardless of which mode is active. The "Suggest from data" button (the call-to-action for AI-assisted) ends up at the BOTTOM of a long section list — the author has to scroll past manual JSON editors and section editors to reach it.

#### Files
- **Modify** `genieChatVisual/src/setupStep5.tsx` Section B (~180 LOC for mode-aware visibility logic + reordering)
- **Modify** `genieChatVisual/style/visual.less` (~30 LOC for collapsed-state styling)
- **Create** `genieChatVisual/src/setupStep5_authoring.test.tsx` (~120 LOC for visibility tests per mode)

#### Behavior per mode
**Preset mode** — Show Authoring Mode + Analytics Domain + read-only sections preview. Hide JSON editor, custom sections list, AI-Suggest panel.

**AI-assisted mode** — Show Authoring Mode + ✨ AI-Suggest panel **promoted to position 2** with prominent "Suggest from data" button + last-run status + read-only preview of proposed sections + small "Override AI proposal" link that reveals the manual editor on click. Auto-fire suggestion once on first selection (with opt-out).

**Custom mode** — Show all manual editing controls (current behavior preserved). Collapse AI-Suggest panel to a one-liner: "Want AI to propose sections? Switch to AI-assisted mode."

#### Implementation note
Field-level visibility is data-driven from a `modeVisibility` map keyed by `insightsAuthoringMode`. Switching modes preserves all field values (existing guarantee unchanged); just toggles render flags. Add a hint badge to the mode dropdown labels: `Preset (recommended)` / `AI-assisted (auto-detect)` / `Custom (advanced)`.

#### Tests (vitest)
- `authoring.visibility.test.tsx` (8 cases): each mode shows the right controls; switching modes doesn't lose values; AI-assist auto-fires once on first selection; "Override AI" link reveals manual editor; mode-switch hides without unmounting (preserves draft state).

#### Risk
Behavior-changing (UX flow shifts), but settings model unchanged. Mitigation: add a "show classic Authoring layout" toggle in Section F (developer settings) so authors who prefer the always-visible layout can opt back in.

#### Acceptance
- Open Setup with no config → pick AI-assisted → "Suggest from data" appears as the second control, no scrolling required.
- Pick Preset → only Analytics Domain visible below; JSON editor hidden.
- Switch from AI-assisted → Custom → manual editor appears with previously-typed values intact.

---

### Total estimate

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

### Why this is the right next wave

- **Closes the discoverability gap** — Wizard handles the "I don't know where to start" problem; Recipes handle the "I don't want to fill in 20 fields" problem; Whole-Config Test handles the "did I get it right?" problem.
- **Addresses the PepPulse narrative gaps** — Specifically softens the "configuration, not development" claim from "overstated" to "delivered" once Wizard + Recipes ship.
- **Pure addition-only** — No breaking changes to existing deployments. Existing configured visuals never see the wizard.
- **Sets up Wave 31** — A wizard that knows how to write `proxy/config.json` from in-visual settings is one step from Wave 31's "single source of truth" work.

---

*Spec compiled from beast-mode subagent investigation, May 2026.*


---

## Part 4 — Wave 35 — Custom SQL Authoring Mode

*Source: `docs/WAVE_35_SPEC.md` — original title: "Wave 35 — Custom SQL Authoring Mode".*

## Wave 35 — Custom SQL Authoring Mode

> Fourth Authoring Mode where each Insights section is a direct SQL query against the bound backend. Deterministic numbers, no AI variance. Stacks with Section H CTE governance. **~7 dev-days.**

---

### Why this wave

Today all three Authoring Modes (Preset / AI-assisted / Custom JSON) generate **prompts** that an LLM translates to SQL. Output varies in shape and reliability — acceptable for narrative, risky for hard numbers (revenue, headcount, regulatory metrics, financial close).

Custom SQL skips the prompt-engineering layer: author writes the exact SQL per KPI/section, the visual executes it via the connected backend (or warehouse-direct), and renders the result as a card. **100% deterministic. Cacheable for hours instead of 30 minutes.**

This is the highest-value capability we can ship after the Wave 32 onboarding wedge — it directly closes the "AI variance" gap surfaced in [PEPPULSE_NARRATIVE_AUDIT.md](ROADMAP.md) (item #5: "70%→99% accuracy is unmeasured").

---

### What it unlocks

1. **Deterministic numbers for the metrics that must be exact** — revenue, SLA compliance, audit counts, regulatory ratios.
2. **Faster + cheaper** — one round-trip; no LLM tokens for those sections.
3. **Cacheable for hours** — SQL hash + binding hash → near-permanent cache.
4. **Section H synergy** — author writes `FROM scoped_sales`; Section H CTE preamble auto-injects governance filters.
5. **Mixed-section pattern** — most powerful: hard KPIs via SQL, soft narrative via AI in the same Insights output.

---

### Architecture

#### Section type discriminator
Every section gets a `kind` field:
```ts
type SectionKind = "ai" | "sql";

interface AiSection { kind: "ai"; title: string; promptInstructions: string; }
interface SqlSection {
  kind: "sql";
  title: string;
  sql: string;
  resultRender: "kpi" | "table" | "chart";
  format?: { numberStyle?: "currency" | "percent" | "compact"; showPriorPeriodDelta?: boolean; };
}
```

Existing sections default to `kind: "ai"` (back-compat).

#### Execution path
- **Databricks Genie backend** — proxy already has `/sql/statements` endpoint; thread the SQL through with profile auth.
- **Azure OpenAI / Bedrock backends** — require explicit `warehouseConnection` in Setup (separate Databricks SQL Warehouse). Custom SQL mode disabled in Setup if no warehouse configured.
- **Section H CTE** — prepended to every SQL section before execution (existing pattern).

#### Validation gates (pre-save)
- SQL syntax check (light — regex for forbidden keywords + paren balance)
- `EXPLAIN <sql>` dry-run via the backend (catches table-not-found, column-not-found, permission errors)
- Forbidden-tables denylist enforced (Section H pattern)
- DML keyword block (already in `sqlExecutor.js`)

#### Cache strategy
Cache key extends [insightsCache.ts](../genieChatVisual/src/insightsCache.ts) with `sqlHash = djb2(section.sql)` for SQL-kind sections. TTL bumped from 30 min → 4 hours for SQL sections (deterministic — only invalidates on SQL edit, schema change, or manual refresh).

---

### Files

- **Create** `genieChatVisual/src/sqlSection.ts` (~180 LOC: types + validators + cache key extension)
- **Create** `genieChatVisual/src/sqlSectionRenderer.tsx` (~220 LOC: KPI big-number / table / chart renderers for SQL results — reuses existing chart primitives)
- **Modify** `genieChatVisual/src/setupStep5.tsx` Section B (~280 LOC: section editor variant with SQL textarea + Test Query button + result preview)
- **Modify** `genieChatVisual/src/visual.tsx` (~150 LOC: route SQL sections through executor instead of prompt builder; integrate renderer)
- **Modify** `genieChatVisual/src/insightsCache.ts` (~40 LOC: extend cache key with sqlHash; bump TTL for SQL sections)
- **Modify** `proxy/server.js` (~80 LOC: extend `/sql/statements` to accept Section H CTE preamble + per-profile auth; add `/sql/explain` for dry-run validation)
- **Modify** `genieChatVisual/capabilities.json` (~15 LOC: optional `warehouseConnection` config for non-Databricks backends)
- **Create** `genieChatVisual/tests/sqlSection.test.ts` (~140 LOC, ~12 vitest cases)
- **Modify** `proxy/__tests__/sqlExecutor.test.js` (~80 LOC, +5 jest cases for new section-aware execution path)

---

### Tests

#### vitest (~12 cases)
- `sqlSection.types.test`: kind discriminator preserves serialization round-trip
- `sqlSection.validate.test`: rejects DML, accepts SELECT, catches paren imbalance
- `sqlSection.cache.test`: cache key includes sqlHash; SQL edit invalidates; schema change invalidates
- `sqlSection.render.test`: KPI renders big number with delta arrow; table renders columns; chart picks reasonable type
- `sqlSection.section_h.test`: CTE preamble correctly prepended before SQL execution

#### jest (~5 cases)
- `sqlExecutor.kind_aware.test`: routes SQL sections through statement endpoint; AI sections through Genie message endpoint
- `sqlExecutor.cte_inject.test`: Section H CTE prepended; forbidden-tables denied
- `sqlExecutor.explain.test`: /sql/explain returns validation errors before save
- `sqlExecutor.cache_ttl.test`: SQL section TTL is 4h; AI section TTL is 30min

---

### Backend support matrix

| Backend | SQL execution path | Notes |
|---|---|---|
| Databricks Genie (Proxy) | Proxy `/sql/statements` with profile PAT/OAuth | Section H CTE auto-prepended |
| Databricks Genie (Direct) | Direct `/api/2.0/sql/statements` with PAT | Same; bypass proxy |
| Databricks AI Gateway | Same as Proxy | Wave 35 ships requiring Gateway end-to-end wiring complete |
| Azure OpenAI | Requires `warehouseConnection` (separate SQL warehouse) | SQL execution decoupled from chat backend |
| AWS Bedrock | Requires `warehouseConnection` | Same |

---

### Risk

- **New code surface** — visual now has TWO execution paths (NLP and direct SQL). Mitigation: shared cache + render layer; section-kind discriminator keeps the boundary clean.
- **Identity / RLS** — direct SQL executes under the profile's identity, just like Genie does. Section H `{{role}}` injection still works. No new identity model.
- **Author skill bar** — authors must write SQL. Mitigation: ship a starter library of SQL templates per common KPI shape (revenue / headcount / SLA / NPS). Document in REPORT_AUTHOR_GUIDE.

---

### Effort breakdown

| Piece | Days |
|---|---|
| Section type discriminator + cache extension | 0.5 |
| SQL section editor (textarea + Test Query + preview) | 1.5 |
| KPI big-number / chart / table renderer | 1.0 |
| Proxy `/sql/explain` for dry-run validation | 0.5 |
| Section H CTE auto-prepend at execution | 0.5 |
| Backend support matrix (warehouseConnection for OpenAI/Bedrock) | 1.0 |
| Tests (vitest + jest) | 1.0 |
| HANDOVER + REPORT_AUTHOR_GUIDE updates + starter SQL library | 1.0 |

**Total: 7.0 dev-days.** Add 1 day buffer for the warehouseConnection wiring on non-Databricks backends → **plan for 8 days**.

---

### Why this matters for the PepPulse pitch

This single capability flips one of the audit's biggest demo risks (`70%→99% accuracy is unmeasured`) into a strength: *"For the metrics that must be exact, authors write SQL directly — no AI in the loop. AI handles the narrative around the deterministic numbers."* That's a credible, measurable claim a sharp executive can verify.

It also makes the **Section H CTE preamble** materially more powerful — a feature we already ship today. A SQL section against a CTE-scoped data universe is governed-by-construction.

---

*Spec compiled from live UX brainstorm + beast-mode architecture review, May 2026.*


---

## Part 5 — UX Re-sequencing Audit (AI Insights / Chat / Setup)

*Source: `docs/UX_RESEQUENCING_AUDIT.md` — original title: "UX Re-sequencing Audit — AI Insights / Chat / Setup".*

## UX Re-sequencing Audit — AI Insights / Chat / Setup

> Compiled from beast-mode investigation, May 2026. Identifies feature ordering changes that would meaningfully improve a first-time user's experience.
>
> **Naming note:** the AI Insights authoring cluster (Authoring Mode + Analytics Domain + Custom AI Insights Sections JSON) lives in **Section A** of the Setup tab (`setupStep5.tsx:2547-2754`). Section B is the separate Knowledge Base toggles (chart/stat/reporting rules). Earlier drafts conflated the two — corrected here and in PEPPULSE_NARRATIVE_AUDIT.md and WAVE_32_SPEC.md.

---

### 1. AI Insights tab — stage order

Current order is wired in [visualHelpers.ts:751-812](../genieChatVisual/src/visualHelpers.ts) (HEADLINE+KPI → TRENDS → DRIVERS/RISKS → RECOMMENDED ACTIONS), with an explicit prompt-chain rationale ("WHAT → WHY → SO WHAT") at line 719-723.

| # | Suggestion | Severity | Effort | Risk |
|---|---|---|---|---|
| 1.1 | Keep RECOMMENDED ACTIONS at the bottom. The "WHAT → WHY → SO WHAT" arc is intentional and aligns with the BLUF/inverted-pyramid pattern — but ALSO add a "Jump to Actions" anchor pill in the HEADLINE card. Executives skim HEADLINE then jump; they don't want ACTIONS hijacking the second card before they've seen the trend. | MEDIUM | small | additive |
| 1.2 | Do NOT swap OPPORTUNITIES and ACTIONS. RISKS/OPPORTUNITIES MUST come before ACTIONS — the prompt explicitly enforces "do not restate risks" (line 807). Swapping breaks the prompt chain. | — | — | (don't do) |
| 1.3 | KPI SNAPSHOT collapsible-after-first-view: YES, but persist per-section state in localStorage (reuse the Wave 27 cache key prefix). Default expanded on first load; collapsed thereafter. | HIGH | small | additive |
| 1.4 | View toggle order is data-driven, not curated — see [visualHelpers.ts:1606-1624](../genieChatVisual/src/visualHelpers.ts). Push order is `narrative → chart → table → sql → trace`. That IS frequency-of-use ordered (analyst flow), but `chart` should precede `table` (it does) and `narrative` is correctly first. No change needed. Re-order for the analyst role only if `roleMode==="analyst"` (sql/trace first). | LOW | small | behaviour-changing |

---

### 2. Chat tab — layout

Current top-to-bottom in [visual.tsx:3340-3445](../genieChatVisual/src/visual.tsx): messages → suggestions ("Try asking") → filters → sync-bar → compose. Note: suggestions render BELOW the conversation, not above as commonly assumed.

| # | Suggestion | Severity | Effort | Risk |
|---|---|---|---|---|
| 2.1 | Collapse suggestions + filters into a single "Refine" accordion above compose. Two adjacent chip-rows (lines 3363, 3417) compete for attention and squeeze the conversation. One accordion, default collapsed once `messages.length > 2`. | HIGH | medium | additive |
| 2.2 | Area/intent picker (Performance/Issue/Risk/Opportunity at line 4484) is BURIED inside `WelcomeSection` and disappears the moment the first message arrives. Promote to a persistent compact pill row pinned above compose, OR surface as a slash-menu in the compose bar. | HIGH | medium | behaviour-changing |
| 2.3 | Per-message action ordering: today's order is view-toggle row first, then feedback. The most-likely first action after reading a reply is "is this right?" (👍/👎) or "show me the data" (Table/Chart). Recommended order: **Chart · Table · Copy · 👍 · 👎 · Regenerate · SQL · Trace** — surface high-frequency primary actions left, governance/dev to the right. | MEDIUM | small | behaviour-changing |
| 2.4 | Cycling placeholder hint in compose: YES — rotate every 6s through 3-4 examples derived from the same `latestActions` array already in scope. Use `aria-live="off"` to avoid SR spam. Pause on focus. | MEDIUM | small | additive |
| 2.5 | Space tabs (multi-space) are correctly above messages — keep. But sync-bar (line 3445) sits BELOW the messages and is easy to miss; move next to the space tabs. | LOW | small | behaviour-changing |

---

### 3. Setup tab — section ordering

Current: 0 → A → B → C → H → D → E → F → G ([setupStep5.tsx:2382, 2523, 2982, 3103, 3206, 3369, 3581, 3733, 3881](../genieChatVisual/src/setupStep5.tsx)).

| # | Suggestion | Severity | Effort | Risk |
|---|---|---|---|---|
| 3.1 | Merge Section A (Profile + Identity) into Section 0. They are one user-flow step ("who am I and what features do I want"), and Section A's domain-label feeds the feature toggles' descriptions. | HIGH | medium | behaviour-changing (settings model unchanged, just rendering) |
| 3.2 | Move Section H (SQL Configuration — CTE preamble, forbidden tables) DOWN after F. The H-after-C "governance grouping" rationale is sound for an admin re-visiting Setup, but a first-time user reaches H expecting "next step" and faces CTE syntax. New optimal order: **0+A → B → C → D → E → F → G → H** (essential → multi-space → orchestration → display → developer → advanced SQL). | HIGH | small | behaviour-changing |
| 3.3 | Add a one-line "Essential / Optional / Advanced" divider strip between sections C and D, and between G and H. Pure visual cue, no settings model change. | MEDIUM | small | additive |
| 3.4 | Section G (Genie space sync) is powerful but only meaningful AFTER C (forbidden columns) and D (multi-space) are configured — current placement at the end is correct. Keep. | — | — | (no change) |

---

### Top 3 quick wins for the leadership demo

1. **3.2 — move Section H to the bottom** (small effort, removes the biggest "what is this?" moment in Setup).
2. **2.2 — pin the area/intent picker** above compose (kills the biggest discoverability gap in Chat).
3. **1.3 — collapse KPI SNAPSHOT after first view** (lets HEADLINE + TRENDS dominate the executive's first scroll).

All three are low-risk and additive-leaning, deliverable in one session.

---

*Audit by beast-mode investigation agent, May 2026. No code modified — analysis only.*


---

## Part 6 — PepPulse Narrative — Honest Audit (Forum-Prep)

*Source: `docs/PEPPULSE_NARRATIVE_AUDIT.md` — original title: "PepPulse Narrative — Honest Audit (Forum-Prep)".*

## PepPulse Narrative — Honest Audit (Forum-Prep)

> Brutal alignment check between the executive narrative and what the code actually does. Use this to know what to NOT promise on stage.
>
> **Source:** Beast-mode investigation agent, May 2026.
>
> **Naming note:** earlier drafts referred to the AI Insights authoring cluster (Authoring Mode + Analytics Domain + Custom AI Insights Sections JSON) as "Section B." The Section B audit confirmed that cluster actually lives in **Section A** (`setupStep5.tsx:2547-2754`). Section B is the separate Knowledge Base toggles (chart/stat/reporting rules). All references in this doc and others now use the corrected Section A label.

---

### 1. Verdict per claim

| Claim | Verdict | Evidence (file paths verified) |
|---|---|---|
| **VALUE — "configuration, not development"** | ⚠ Partially | Setup tab is rich (8 sections A–H) but `setupAccessEnabled` defaults OFF (`settings.ts:845`) and proxy `config.json` is hand-edited JSON outside the visual — not no-code. |
| **VALUE — "single foundation, every domain"** | ✅ Delivered | Connector registry (`connectorRegistry.ts:387`) is genuinely declarative; backends share `ProxyChatBackend` base + uniform `BackendAdapter` contract. |
| **IMPACT — "instant board-ready briefings"** | ✅ Delivered | `buildHybridInsightsStagePrompts` (`visualHelpers.ts:872`) wired through `runInsights` (`visual.tsx:1661`); two-tier cache (Wave 27) keeps repeat opens instant. |
| **IMPACT — "follow-up questions in plain language"** | ✅ Delivered | Chat tab + `GenieClient.startConversation/sendMessage` on Direct & Proxy; OpenAI/Bedrock route through proxy `/openai/conversations/*` (`server.js:1737-1947`). |
| **IMPACT — "trust visible to every user"** | ❌ Overclaimed | Scope/security badge **was removed from the header** in 49.10 (`visual.tsx:2574-2577`). Posture only visible inside Developer Tools modal, which is gated behind a toggle that defaults OFF. End-viewers see nothing. |
| **LEARNING — "ready for any future AI backend"** | ⚠ Partially | 4 modes wired (proxy, direct, azure-openai, bedrock). **Gateway/MCP is a stub** — `GATEWAY_MCP.md:4` states "🔴 Not yet wired end-to-end"; descriptor's `factory` returns the regular `GenieClient` (`connectorRegistry.ts:316`). |
| **BRIGHTSPOT — sandbox-blocked → proxy** | ✅ Delivered | `genie.ts:4-6` enforces XHR-only; proxy at `127.0.0.1:8787` with dual-bind. |
| **BRIGHTSPOT — trust at AI boundary** | ⚠ Partially | Sanitization is real (`sqlExecutor.js:110-120` blocks DML; `server.js:622-631` redacts tokens) — but the *visible* badge is gone. |
| **BRIGHTSPOT — variance 70→99%** | ❌ Unverifiable | No measurement artifact in repo — no benchmark fixture, no eval harness, no commit narrative quantifying it. Anecdotal claim only. |

---

### 2. Top 5 demo risks (ranked by likelihood-of-discovery)

1. **Gateway/MCP is a stub but listed as "ready"** — A judge clicking "Gateway" gets Direct-mode behavior silently. Highest risk because it's 1 click away.
2. **"No-code deployment" is overstated** — Adding a new Genie space / OpenAI deployment / Bedrock KB still requires editing `proxy/config.json`. Risk: a "deploy in days" claim invites the "show me from zero" follow-up.
3. **Governance not visible to viewers** — The narrative says "visible to every user" but the header badge was removed. Risk: an exec asks "where do I see scope/RLS posture as a viewer?" — the answer today is "you don't."
4. **Confidence indicator hidden** — Removed from header (`visual.tsx:2601-2606`), now only in Developer Tools modal. Contradicts "trust visible" directly.
5. **70%→99% accuracy is unmeasured** — No eval suite. Risk: a technical audience asks "how do you measure 99%?" and there's no answer.

---

### 3. Strengths the narrative UNDER-sells

1. **Connector architecture is genuinely extensible** — `connectorRegistry.ts` is real "add-a-backend-in-one-file" plumbing. The architecture *enforces* extensibility, doesn't just permit it. Mention "single-file connector adds" by name.
2. **Defense-in-depth security is more layered than claimed** — sanitization at *three* layers: visual (Wave 22 Section C inputs), proxy (token redaction in error bodies), `sqlExecutor.js` (DML keyword blocklist), plus `X-Request-Id` correlation across visual → proxy → Databricks. Enterprise-grade — narrative reduces it to a "badge."
3. **Cache architecture is mature** — Wave 27 two-tier with `${spaceId}|${stageHash}|${schemaHash}|${themeIndependent}` fingerprinting (CLAUDE.md tripwire) means schema/binding drift auto-invalidates. "Instant briefings" is actually true on second-open after a refresh.

---

### 4. Stage advice — what to do differently

**DO**
- Demo with **Proxy mode + Direct mode** only.
- Lead with the connector registry and three-layer security — those hold up to scrutiny.
- Show Section H pre-filter CTE in action — that's the most differentiated capability.
- Be honest about the platform constraint (.pbiviz install per author).

**DON'T**
- Click Gateway during the demo.
- Promise "visible governance to viewers" without first turning on `showSetupAccess`.
- Cite the 70% → 99% number unless you can show the eval rig (you can't, today).
- Claim "no-code" — say "configuration over development" instead.

**SOFTEN**
- "Trust visible to every viewer" → "Trust visible to authors today; viewer-facing trust signals planned for Wave 33."
- "5 backends" → "4 production backends + 1 preview (AI Gateway)."
- "Single foundation, every domain" → "Single foundation, every backend — multi-domain via Section D + Supervisor (Section E)."

---

### 5. Quick wins to ship before the forum (if there's time)

| # | Item | Effort | Closes which gap |
|---|---|---|---|
| 1 | Re-add a small "Scope" pill to the header (read-only, no toggle) showing the current Section H scope summary | half a day | #3 + #4 (governance visibility) |
| 2 | Mark Gateway/MCP option in the Setup dropdown with "(preview)" suffix and disable behind a feature flag | 1 hour | #1 (Gateway misclick) |
| 3 | Add a one-paragraph eval methodology note to `docs/QUALITY_METHODOLOGY.md` — even an honest "we measure structure, not answer correctness; eval suite is on the roadmap" closes the credibility gap | 1 hour | #5 (unmeasured claim) |
| 4 | Wave 31 (config from visual settings) — even a partial v1 closes the "no-code" gap meaningfully | 1-2 days | #2 (proxy config.json edits) |

If the forum is in days, ship #1 + #2 + #3 — they collectively close 4 of the 5 demo risks for less than a day of work.

---

### 6. Bottom-line

The narrative is **directionally right** but **specifically over-promises** on viewer-facing trust signals, backend count, and quality metrics. The strongest evidence in the codebase is for the **connector architecture** and the **defense-in-depth security**. Lead with those; soften the rest. With the three quick wins above, the narrative tightens to honest in under a day.

---

*Audit completed by beast-mode subagent, May 2026. Re-run before each major leadership demo as the codebase evolves.*


---

## Part 7 — Settings Cockpit Refactor Screening (IDEA-038)

*Source: `docs/SETTINGS_COCKPIT_REFACTOR_SCREENING.md` — original title: "Settings Cockpit Refactor Screening".*

## Settings Cockpit Refactor Screening

Date: 2026-04-30

Scope: end-to-end screening of the Power BI custom visual settings surface, with special focus on AI Insights, Chat, generic Power BI settings, RLS/OLS/security posture, custom code, incomplete work, and refactor risk.

### Executive Call

Yes, the idea is directionally correct: AI Insights and Chat should become separate authoring modules, and generic host/runtime settings should not be mixed into the same Step 5 form.

Claude's caution is valid only against doing this as one immediate big-bang refactor. The current code has enough persistence, runtime, and test coupling that a direct rewrite would be risky. The right move is to start the refactor now as a staged architecture track:

1. Fix settings persistence guardrails first.
2. Freeze a taxonomy of generic versus AI Insights versus Chat settings.
3. Add new scoped settings with legacy fallback.
4. Split the setup UI into feature-gated sub-tabs.
5. Rewire runtime reads after migration coverage exists.

In short: take it up, but do it as a controlled engine separation, not a cockpit demolition.

### Screening Method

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

### Current Architecture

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

### Key Findings

#### 1. AI Insights and Chat are still coupled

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

#### 2. The feature gate is runtime-only, not setup-structural

`enabledFeatures` is a useful start, but it currently changes runtime tabs and auto-fire behavior more than the authoring experience.

Impact: Chat-only authors still see AI Insights-oriented form areas; Insights-only authors still see Chat/multi-space/supervisor/dev flow areas. This is the cockpit problem.

Recommendation:

```text
both         -> Setup tabs: AI Insights | Chat
insightsOnly -> Setup tab: AI Insights
chatOnly     -> Setup tab: Chat
```

No "this setting has no effect in mode X" hints should remain after the split. If a setting has no effect for a module, it should not be visible in that module.

#### 3. Settings persistence has a real loophole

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

#### 4. Validation is visible, but Apply does not enforce it

`setupStep5Validation.ts` has useful validators. It can mark errors such as an invalid supervisor endpoint. The comments say validation is used to refuse persist when `overall` is `err`, but `SetupPanel.handleApply()` currently writes the entire draft via `host.persistProperties()` without checking `validateAll()`.

Impact: authors can persist structurally invalid advanced settings.

Recommendation:

- Block Apply when any section validation result is `err`.
- Keep warnings/info non-blocking.
- Add a test for "invalid Section E cannot Apply".

#### 5. Generic versus feature-specific ownership is inconsistent across docs

There are two competing directions:

- `CLAUDE.md` says operational setup belongs in the in-visual Setup tab and Power BI format pane should stay presentation-focused.
- `AGENDA.md` IDEA-038 says generic infrastructure should move to the Power BI format pane, including connection/security/dev/feature gate.

Impact: future changes can fight the documented tripwire.

Recommendation: update the rule before implementing:

- Power BI format pane owns stable generic host/runtime settings.
- In-visual Setup owns feature-specific authoring workflows.
- Connection is the only gray area because the current in-visual flow has profile discovery and validation. If moved to the format pane, keep a read-only status/test panel in Setup.

#### 6. File and module size are now a maintenance risk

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

#### 7. Incomplete or junk-like edges

Not fatal, but worth cleaning during the refactor:

- Guided Page 6 still presents Trusted SQL examples as a placeholder even though Section G now has the editor.
- Section G SQL example `Validate` button is disabled.
- `setupStep5.tsx` has `void setDraftField; // reserved for future targeted setters`.
- `setupStep5Guided.tsx` uses a runtime `require("./setupStep5").STEP5_FIELDS` to avoid circular dependency.
- `visual.less` has duplicate setup and modal selector regions from incremental additions.

Recommendation: remove or complete these while splitting modules. Do not carry placeholders into the new module architecture.

### Proposed Taxonomy

#### Power BI Format Pane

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

#### AI Insights Setup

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

#### Chat Setup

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

### Migration Approach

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

### Suggested Phase Plan

#### Phase 0 - Guardrails first

- Add missing `capabilities.json` fields.
- Add settings/capabilities parity test.
- Enforce validation errors on Apply.
- Align `CLAUDE.md`, `AGENDA.md`, and author docs on generic versus feature ownership.

#### Phase 1 - Taxonomy and migration skeleton

- Add scoped settings to `GenieVisualSettings`, `settings.ts`, `capabilities.json`, and `SetupDraft`.
- Add migration/fallback helper.
- Add tests for old PBIP values hydrating both new modules.

#### Phase 2 - Setup shell split

- Add `setupShell.tsx`.
- Render feature-gated tabs from `enabledFeatures`.
- Keep existing sections embedded temporarily, but behind the new shell.

#### Phase 3 - AI Insights module

- Move Section A's Insights-specific controls into `aiInsightsSetup.tsx`.
- Move AI-assisted suggestion panel, DomainPicker, CustomSectionsEditor, and HybridPreview.
- Remove Chat/generic fields from AI Insights setup.

#### Phase 4 - Chat module

- Move multi-space, supervisor/fusion, Section G, history-related UX, and Chat-specific context settings into `chatSetup.tsx`.
- Complete or remove SQL Validate stubs.

#### Phase 5 - Runtime rewire

- `runInsights` reads only `insights*`.
- `runAssistant`, `runSyncedAssistant`, and `runFusion` read only `chat*` except for explicit global infrastructure.
- Update cache keys to include scoped settings.

#### Phase 6 - Cleanup

- Delete old Step 5 metadata that no longer maps to a visible module.
- Remove no-effect hints.
- Remove placeholder guided pages.
- Split CSS by setup module or at least group selectors by module.

### Final Recommendation

Take the refactor. The current design is already at the point where more AI Insights work will make the settings page harder to reason about. The feature gate was the right first step, but it is incomplete because it does not split the authoring surface.

The safest decision is not "do nothing"; it is "start with guardrails, then split deliberately." Duplication is acceptable here because AI Insights and Chat are different products sharing one visual frame. Separate engines will make the code easier to follow, easier to test, and much clearer for report authors.
