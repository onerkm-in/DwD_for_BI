# UniBridge AI for Power BI — Active Agenda / Checklist

> **Purpose:** rolling priority list. Read first by every LLM onboarding to this repo (after CLAUDE.md and the latest HANDOVER block). Updated at the end of every session.
> **Maintenance:** keep this file ≤ 1 screen. When an item ships, move it from **Now** / **Next** to **Recently shipped** with the session number; when shipped items pile up, prune the oldest.
> **Source of truth for status:** [docs/FEEDBACK_TRACKER.md](docs/FEEDBACK_TRACKER.md) (BUG-NNN / IDEA-NNN). This file is the *roadmap view*, not the ticket database.

---

## 🟢 Now — actively in flight

- **Live-test pending in PBI Desktop (Session 48 redesign + Session 47 + Session 46)** — Open `PBI/DwD_PBI_Demo.pbip` → Setup capsule → Edit Configuration → Step 5 and exercise the full redesign: mode toggle (Guided ↔ Advanced), Section 0 feature gate (radio + tab-strip hide), every section's (i) popovers, search bar (`kb`, `multi`, `supervisor` queries), step-level Export / Import JSON, Show diff modal, Reset all, Validate toggle, per-section presets dropdown, Section D per-slot status dots, Section F bulk on/off, Section G Load from Genie + Show diff + (with caution) Push to Genie. Confirm round-trip after save+reopen.
- **BUG-015 follow-up** — add a jest assertion that every cost-bearing route in `proxy/server.js` has both `rateLimitMiddleware` and `sharedKeyMiddleware` mounted. Especially urgent now that 48.12 + 48.16 added two new `/assistant/space-*` routes that share the gating via the prefix mount.
- **Optional polish** — add `displayName` + `dataDomain` per profile in local `proxy/config.json` (gitignored). Without it the proxy uses title-cased fallbacks (`hse → Hse`) which work but are suboptimal; with it labels read as `HSE helper`, `Customer & returns helper`, etc. Documented in `proxy/config.example.json`.

---

## 🟡 Next — Databricks-first closeout

(Empty — all queued items are now shipped or parked. See **Live-test pending** in the Now slot above and **Low priority parked** below.)

---

## 🟣 Low priority — parked

- **Gateway MCP end-to-end** — explicitly parked per user direction. Plan + regression-risk gates locked in [`docs/GATEWAY_MCP_GAP.md`](docs/GATEWAY_MCP_GAP.md). High-risk, requires real Databricks AI Gateway + dedicated branch. Pick up when there's time and a workspace to test against; the demo page `pg_genie_gateway` already carries the experimental marker so users aren't surprised.
- **IDEA-016 phase 3** — Databricks SQL profile table + secret manager loaders, layered behind the existing `profileRegistry`. Phase 2 (env-var loader) shipped in Session 41; phase 3 needs async I/O wrapped in a sync facade with a cache. Useful when an organisation already centralises secrets in Azure Key Vault / Databricks Secrets / AWS Secrets Manager.
- **IDEA-019** — Azure OpenAI + AWS Bedrock demo pages (gated on real cloud-AI creds; IDEA-018 parent shipped).
- **IDEA-021** — In-app proxy configuration (hybrid). Move admin-tunable profile fields (host/token/spaceId/warehouseId/schemaContext) behind a `/admin/profiles` write endpoint persisting to a sidecar `profiles.json`, and end-user-tunable fields (displayName/dataDomain/suggestedQuestions/crossDomainNotes) behind a session-scoped `/session/profile-overrides` endpoint that holds in-memory only. Setup tab in the visual becomes the configuration surface. Auth: separate `GENIE_PROXY_ADMIN_KEY`. **Parked** — needs alignment on persistence target, auth split, and bootstrap behaviour before code. Foundation already mapped; revert from this branch is clean.

---

## 🟣 After Databricks closeout — Cloud-AI backends

6. **IDEA-019** — Azure OpenAI + AWS Bedrock demo pages. Add real profiles to gitignored `proxy/config.json`, smoke each through the proxy, then add **Page · Azure OpenAI** and **Page · AWS Bedrock** to the demo PBIP. Document model/region/KB-ID surfacing in the Setup summary. Out of scope: production hardening (rate limits, IAM scoping, secret rotation).

---

## 🔵 Backlog — captured but not yet sequenced
(Empty — all backlog items shipped. Closed in this branch: BUG-001 / BUG-002 / BUG-003 / BUG-006 / BUG-009 / BUG-013 / BUG-014 · IDEA-004 / IDEA-006 / IDEA-008 / IDEA-009 / IDEA-010 / IDEA-011 / IDEA-012 / IDEA-013 / IDEA-014 / IDEA-015 / IDEA-016 phases 1+2 / IDEA-017 / IDEA-018 / IDEA-020. Live-test in PBI Desktop is the only remaining work; Gateway MCP + IDEA-016 phase 3 + IDEA-019 are parked under Low priority.)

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

## ✅ Recently shipped

| Session | Date | What |
|---|---|---|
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

## 🌐 Strategic / longer-horizon

See [auto-memory `roadmap_architecture.md`](C:\Users\rajes\.claude\projects\d--Working-Folder-Projects-DwD-AI-Assistant-for-PBI\memory\roadmap_architecture.md) for the full distribution + production-readiness plan. Highlights:

- Sprint 1 (CI Foundation) — GitHub Actions: lint + tsc + vitest + proxy jest + package build per PR. Branch protection. **Not started.**
- Sprint 2 (Module Split) — `visual.tsx` (2200+ lines) → `core/` + `features/` + `shell/pbi/`. Unlocks parallel dev + future shells (web component, browser extension, portal).
- Sprint 3 (Release Process) — semver + staging proxy deploy on merge.
- Sprint 4 (Onboarding) — CONTRIBUTING.md, ADRs.

---

## 📋 Test counts (last green)

- vitest: **492/492** (unchanged through Session 47 — Setup Step 5 is UI-only; covered by manual live-test, no new vitest cases yet)
- proxy jest: **78/78** unchanged
- tsc / eslint: clean across 7 incremental commits
- `.\build.ps1`: PASS each commit — `.pbiviz` grew 215.4 → 221.1 KB (+5.7 KB for ~70 input controls)

_Last updated: Session 47 — Setup tab Step 5 "Advanced configuration" full operational field exposure (2026-04-27)_
