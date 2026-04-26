# DwD AI Assistant for PBI — Active Agenda / Checklist

> **Purpose:** rolling priority list. Read first by every LLM onboarding to this repo (after CLAUDE.md and the latest HANDOVER block). Updated at the end of every session.
> **Maintenance:** keep this file ≤ 1 screen. When an item ships, move it from **Now** / **Next** to **Recently shipped** with the session number; when shipped items pile up, prune the oldest.
> **Source of truth for status:** [docs/FEEDBACK_TRACKER.md](docs/FEEDBACK_TRACKER.md) (BUG-NNN / IDEA-NNN). This file is the *roadmap view*, not the ticket database.

---

## 🟢 Now — actively in flight

_(Nothing currently in flight. End-of-Session-25 state.)_

---

## 🟡 Next — top of the queue (in order)

1. **BUG-005** — Trend pill light-theme styles missing. Move `.gn-trend-up` / `.gn-trend-down` out of the dark-mode block.
2. **BUG-004 + BUG-008 + IDEA-007** — Bundled responsive header pass (overlap fix + adaptive sizing + compact mode).
3. **BUG-007 + IDEA-003 + IDEA-004** — Header / landing cleanup (title sync, merge info pill, drop hero).
4. **Live test pending: Direct mode** — End-to-end smoke in PBI Desktop against a real Databricks workspace (validates Session 24 work).

---

## 🔵 Backlog — captured but not yet sequenced

- **BUG-013** — Supervisor fusion output leaks "Genie space" jargon and internal profile keys ("as reported by the sales Genie space", "ops and hse Genie spaces were unavailable…"). Generic-only fix: rewrite supervisor synthesis prompt + strip the phrase "Genie space" from all KB / proxy / rule strings, anonymise source-block headings. **No tenant-specific label tables.** Brainstorm citation policy (single voice vs neutral source attribution vs persona toggle) before any code. Detail in FEEDBACK_TRACKER.
- **IDEA-011** — Scale multi-space from 4 to up to 10 with a "Number of Spaces" picker. Cross-workspace already supported; the open questions are format-pane UX (individual slots vs JSON array vs hybrid) and a Fusion cost cap separate from the connection count. **Design discussion locked in FEEDBACK_TRACKER before code.**
- **IDEA-006** — Dynamic suggestions from Genie home `suggested_questions` payload.
- **IDEA-008** — Route Genie clarifying follow-ups into Chat tab follow-up suggestions (currently dropped on the floor by `stripClarifyingQuestions`).
- **IDEA-009** — Configurable AI Insights cache TTL (format-pane setting; default 30 min).
- **BUG-009** — Chat history save failure (Supervisor mode). Needs proxy logging first to disambiguate the three hypotheses.
- **BUG-002** — "Status 0" surfaced as a clearer "Proxy offline" message + auto health check on visual load (IDEA-001 + IDEA-002 grouped).

---

## ✅ Recently shipped

| Session | Date | What |
|---|---|---|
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

- vitest: **354/354**
- proxy jest: **62/62**
- tsc / eslint: clean
- `.\build.ps1`: PASS — `.pbiviz` 196.6 KB

_Last updated: end of Session 26 (2026-04-26)_
