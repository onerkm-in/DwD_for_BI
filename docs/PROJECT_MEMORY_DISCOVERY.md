# Project Memory: Discovery & Documentation Phase (2026-04-25 → 2026-04-26)

This document serves as the persistent "memory" of the audit, discovery, and active fix phase. It consolidates all findings, root causes, user feedback, and **what has been resolved so far**.

> **Last touched:** 2026-04-26 — Session 25 added LLM onboarding scripts (`scripts/llm_onboard.py` + `scripts/llm_wrapup.py`) with crash detection via `.dwd-session.state.json`. Session 24 closed BUG-012 (Direct mode revival) and IDEA-010 (Node engines + build.ps1 refusal). Session 23 closed BUG-003 / BUG-010 / BUG-011 and raised IDEA-008 / IDEA-009. See `HANDOVER.md` for technical detail and the Feedback Tracker for status.

## 1. Technical Audit Summary

### The "Status 0" Connectivity Wall (BUG-002)
- **Observation**: Visual fails with "Request failed with status 0" on Windows.
- **Root Cause**: Windows IPv6 loopback behavior. The browser attempts to reach `localhost` via `::1` (IPv6), fails, and doesn't fall back to `127.0.0.1` consistently.
- **Evidence**: Session logs show failures occurring in exactly 2 seconds on subsequent requests.
- **Solution**: Bind the Proxy server to both `127.0.0.1` and `::1` explicitly.

### The System Prompt Leakage (BUG-003) — ✅ RESOLVED 2026-04-26
- **Observation**: Genie answers were prefixed with the raw system prompt/instructions.
- **Root Cause**: The Proxy's polling handler returned Databricks' raw `data` directly. Databricks puts the user's question in `data.content` and the AI answer inside `attachments[].text.content`.
- **Resolution**: `normalizeGenieResponse(data)` in `proxy/server.js` rewrites `data.content` from joined `attachments[].text.content` (or `''` if no answer text). Wired into the GET poll handler. Covers single + multi-space Insights and Chat. Direct mode still leaks (bypasses proxy, dev/demo only).

### History Save Failure (BUG-009)
- **Observation**: Visual logs `WARN: Chat history could not be saved` after successful supervisor responses.
- **Root Cause**: Potential SQL table missing or permissions issue when writing synthesis results to the Databricks history table.

---

## 2. UI/UX "Look & Feel" Roadmap

The guiding principle for the next phase is **Clean, Minimalist, and Data-Driven.**

### Space Optimization
- **IDEA-003**: Merge the "(i) Information" icon into the "Connected" status pill.
- **IDEA-004**: Remove the large Hero logo and application name from the chat landing page.
- **IDEA-007**: Implement "Auto-Shrink" for typography and header elements instead of just wrapping.

### Content & Branding
- **BUG-007**: Sync the internal header title/subtitle with the standard Power BI Title/Subtitle metadata.
- **IDEA-006**: Replace static "Quick Start" and "Try Asking" buttons with dynamic `suggested_questions` from the Genie API.

---

## 3. Current State of Workspace
- **Database**: `vw_smpl_dim_product` has been restored with `category` and `sub_category` columns.
- **Documentation**: [FEEDBACK_TRACKER.md](file:///d:/Working_Folder/Projects/DwD_AI_Assistant_for_PBI/docs/FEEDBACK_TRACKER.md) is the source of truth for all 16 tracked items (9 Bugs, 7 Ideas).
- **Proxy**: The proxy is running locally at `http://127.0.0.1:8787`.

## 4. Next Steps (Authorized only when USER confirms)

### Done in Session 23 (2026-04-26)
1. ✅ **Data Normalization** — `normalizeGenieResponse` in proxy poll handler (BUG-003).
2. ✅ **Insights Output Cleanup** — `stripClarifyingQuestions` removes Genie clarifying follow-ups from AI Insights output (BUG-010).
3. ✅ **AI Insights Caching** — two-tier (memory + localStorage, 30-min TTL) keyed by scope/space/profile so PBI page-switch and theme-apply no longer trigger fresh 5-stage runs (BUG-011).

### Done in Session 24 (2026-04-26)
4. ✅ **Direct Mode Revival** (BUG-012) — `genie.ts` now does true browser → Databricks Genie REST with PAT for dev / lower envs. BUG-003 fix mirrored client-side via `extractAnswerText`. Proxy-only features (feedback, history, supervisor, Phase 2 confidence) silently no-op. Status pill shows `Direct (dev only)` warn-level.
5. ✅ **Node Version Sharpened** (IDEA-010) — `engines: ">=18 <23"` codified in `genieChatVisual/package.json`; `build.ps1` refuses Node 23+ with a clear message. CLAUDE.md tripwire wording corrected: Node 22 is NOT broken — that was an over-generalisation. Node 18–22 supported, Node 24+ broken.

### Still pending (priority order)
1. **BUG-001** Copy disabled even with content visible — one-line fix.
2. **BUG-006** Stale confidence after FAILED — clear `confidenceLog`/`confidencePending`.
3. **BUG-005** Trend pills missing light-theme styles.
4. **BUG-004 + BUG-008 + IDEA-007** Bundled responsive header pass.
5. **BUG-007 + IDEA-003 + IDEA-004** Header / landing cleanup.
6. **IDEA-006** Dynamic suggestions from Genie home payload.
7. **IDEA-008** Route Genie clarifiers to Chat follow-up suggestions.
8. **IDEA-009** Configurable insights-cache TTL.
9. **BUG-009** Chat history save failure — needs proxy logging first.
10. **BUG-002** "Status 0" — environment / proxy startup; mitigated by IPv4/IPv6 dual-bind already in place.

### Live test pending (Session 24 deliverables)
- **Direct mode end-to-end smoke** in PBI Desktop against a real Databricks workspace. Set `connectionMode = "direct"`, fill in `host` + `token` + `spaceId`, clear `apiBaseUrl`. Run AI Insights and Chat. Verify: BUG-003 fix applies (no system prompt in HEADLINE), polls hit `*.azuredatabricks.net` directly, status pill reads "Direct (dev only)" amber.

## 5. Active Tripwires (don't break these)

- **BUG-003 fix is now applied on BOTH transports** — proxy via `normalizeGenieResponse` and Direct mode via `extractAnswerText` in `genie.ts`. If you add a new transport, mirror the same logic.
- **Direct mode is dev-only** — PAT is exposed in browser memory. PBI Desktop only (PBI Service may fail CORS on `*.azuredatabricks.net`). Status pill flagged warn-level "Direct (dev only)" with feature-disable list in tooltip.
- **Direct mode silently disables**: feedback log, history persistence, supervisor synthesis, Phase 2 (LLM business reason) confidence. All return early without network calls.
- **Node version constraint is enforced**: `genieChatVisual/package.json` declares `>=18 <23`. `build.ps1` refuses Node 23+. Don't loosen this without verifying pbiviz on the new major.
- **AI Insights cache key includes `connectionMode`** — direct vs proxy don't cross-pollute. If a future change makes theme affect Genie output (it shouldn't), bump the cache prefix from `dwd-ai-insights:v1:` to `:v2:`.
- **`stripClarifyingQuestions` only applies on the AI Insights path** (`visual.tsx` insights-stage intake). Chat tab still shows clarifying questions inline — intentional until IDEA-008 lands.
