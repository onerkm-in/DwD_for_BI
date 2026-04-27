# UniBridge AI for Power BI — Active Agenda / Checklist

> **Purpose:** rolling priority list. Read first by every LLM onboarding to this repo (after CLAUDE.md and the latest HANDOVER block). Updated at the end of every session.
> **Maintenance:** keep this file ≤ 1 screen. When an item ships, move it from **Now** / **Next** to **Recently shipped** with the session number; when shipped items pile up, prune the oldest.
> **Source of truth for status:** [docs/FEEDBACK_TRACKER.md](docs/FEEDBACK_TRACKER.md) (BUG-NNN / IDEA-NNN). This file is the *roadmap view*, not the ticket database.

---

## 🟢 Now — actively in flight

- **Live-test pending** — open `PBI/DwD_PBI_Demo.pbip` and validate the latest session's combined slice in PBI Desktop:
  1. **Setup flow (IDEA-017 + BUG-014)** — Connected/Setup capsule → Step 1→4 → change Transport, watch Backend gate, edit details, Apply, switch Dev-Tools tabs, save+reopen, confirm persistence.
  2. **Progress widget (IDEA-020 Phases 1–3)** — Insights + Chat + fusion all use the same widget; friendly text only.
  3. **BUG-013 fix (IDEA-020 Phase 4)** — supervisor synthesis output should now read like "as reported by the Sales helper" instead of "as reported by the sales Genie space". Configure `displayName` + `dataDomain` per profile in `proxy/config.json`, run a multi-space supervisor question, and confirm the fused answer never contains the phrase "Genie space" or raw profile keys.

---

## 🟡 Next — Databricks-first closeout (in order)

1. **IDEA-018** — Per-mode demo pages in `DwD_PBI_Demo`, Databricks-confirmed paths first:
   - Page · Proxy · Single Space (reuse `dwd_genie_single`)
   - Page · Proxy · Multi-Space (reuse `dwd_genie_multi`)
   - Page · Proxy · Supervisor (reuse `dwd_supervisor`)
   - Page · Direct (new instance, blank PAT, "fill in locally" callout)
   - Page · Gateway (experimental / WIP — also drives the missing MCP `tools/call` schema work end-to-end)
3. **IDEA-015** — Low-code / no-code Proxy Setup. Guided Proxy step in Setup: connect proxy, show health/config source/auth, refresh profiles, select profile, validate, test question.
4. **IDEA-016** — Dynamic profile registry. Keep UniBridge AI Proxy lean: load profiles from pluggable config sources (`config.json`, env, Databricks SQL table / secret manager later) so new projects/backends onboard without code changes.
5. **IDEA-011** — Multi-space count picker. Primary Genie space stays fixed; when Multi-space is enabled, authors choose 1-9 additional spaces (max 10 total) with a dropdown/stepper, then Setup reveals only the needed slots.
6. **BUG-004 + BUG-008 + BUG-007** — Header cleanup reconciliation. Final audit of visual alignment and redundant titles after recent UI shifts.

---

## 🟣 After Databricks closeout — Cloud-AI backends

6. **IDEA-019** — Azure OpenAI + AWS Bedrock demo pages. Add real profiles to gitignored `proxy/config.json`, smoke each through the proxy, then add **Page · Azure OpenAI** and **Page · AWS Bedrock** to the demo PBIP. Document model/region/KB-ID surfacing in the Setup summary. Out of scope: production hardening (rate limits, IAM scoping, secret rotation).

---

## 🔵 Backlog — captured but not yet sequenced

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
| 36 | 2026-04-27 | **IDEA-020 Phase 5 shipped** — proxy `/supervisor/conversations/start-stream` NDJSON endpoint + `GenieClient.startSupervisorStream` + per-helper chips wired into the chat ProgressIndicator. Graceful fallback to non-streaming flow on older proxies. proxy jest 68/68. Live-test pending after proxy restart. |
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

- vitest: **459/459** (366 + 37 connection-matrix + 56 progress-vocab/icon-inference)
- proxy jest: **68/68** (62 + 3 profile-discovery + 3 supervisor-stream validation)
- tsc / eslint: clean
- `.\build.ps1`: PASS — `.pbiviz` 209.5 KB

_Last updated: Session 36 IDEA-020 Phase 5 — supervisor NDJSON streaming + helper chips (2026-04-27)_
