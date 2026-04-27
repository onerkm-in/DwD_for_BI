# Project Memory: Discovery & Documentation Phase (2026-04-25 → 2026-04-26)

This document serves as the persistent "memory" of the audit, discovery, and active fix phase. It consolidates all findings, root causes, user feedback, and **what has been resolved so far**.

> **Last touched:** 2026-04-27 — Session 46 generic-supervisor proxy refactor + visual hardening + **BUG-015** (rate limiter + sharedKey middleware extended to `/supervisor` `/confidence` `/openai` `/bedrock`, previously open on cost-bearing paths even with sharedKey set). Sessions 27→45 also captured: setup-screen direction (IDEA-012), BUG-001 / BUG-002 / BUG-003 / BUG-005 / BUG-006 / BUG-009 / BUG-010 / BUG-011 / BUG-012 / BUG-013 / BUG-014 closed; IDEA-004 / IDEA-006 / IDEA-008 / IDEA-009 / IDEA-010 / IDEA-011 / IDEA-012 / IDEA-013 / IDEA-014 / IDEA-015 / IDEA-016 phases 1+2 / IDEA-017 / IDEA-018 / IDEA-020 shipped.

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

### Configuration UX
- **IDEA-012**: Move operational Genie configuration out of the Power BI format pane and into an in-visual Setup tab. The format pane should keep visual presentation controls only: Appearance, Header & Layout, UI scale/compact mode, and a toggle to show setup access.
- Setup access should be clutter-free: clicking the existing Connected / status capsule opens the Developer Tools modal; when enabled, the modal shows a Setup tab beside Diagnostics and Session Log.
- PAT/token fields remain available because the report author is the developer/operator in this workflow. Mask secrets by default and add a reveal toggle. Treat this as author-visible secret storage, not a secure vault.
- The proxy should expose safe profile discovery (profile names and non-secret metadata) so authors do not type blind profile keys. Never return proxy-side PATs from the proxy.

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

### Done in Session 26 (2026-04-26)
6. ✅ **BUG-001 Copy Button** — Copy now enables whenever visible AI Insights content exists, even after a partial/failed run.
7. ✅ **BUG-006 Stale Confidence** — Failed chat requests clear pending confidence state and suppress the stale indicator beside failed messages.

### Captured in Session 27 planning (2026-04-26)
8. 🟡 **IDEA-012 Setup Screen Migration** — Product direction agreed. First opt-in Setup tab shell implemented; operational form/editing still pending.

### Still pending (priority order)
1. **IDEA-012** Move operational Genie settings to the in-visual Setup tab; keep Power BI format pane focused on appearance/layout.
2. **BUG-005** Trend pills missing light-theme styles.
3. **BUG-013** Supervisor fusion output leaks "Genie space" jargon — design discussion before code.
4. **IDEA-011** Scale multi-space from 4 to up to 10 — design discussion before code.
5. **IDEA-006** Dynamic suggestions from Genie home payload.
6. **IDEA-008** Route Genie clarifiers to Chat follow-up suggestions.
7. **IDEA-009** Configurable insights-cache TTL.
8. **BUG-009** Chat history save failure — needs proxy logging first.
9. **BUG-002** "Status 0" — environment / proxy startup; mitigated by IPv4/IPv6 dual-bind already in place.

### Live test pending (Session 24 deliverables)
- **Direct mode end-to-end smoke** in PBI Desktop against a real Databricks workspace. Set `connectionMode = "direct"`, fill in `host` + `token` + `spaceId`, clear `apiBaseUrl`. Run AI Insights and Chat. Verify: BUG-003 fix applies (no system prompt in HEADLINE), polls hit `*.azuredatabricks.net` directly, status pill reads "Direct (dev only)" amber.

## 5. Active Tripwires (don't break these)

- **BUG-003 fix is now applied on BOTH transports** — proxy via `normalizeGenieResponse` and Direct mode via `extractAnswerText` in `genie.ts`. If you add a new transport, mirror the same logic.
- **Direct mode is dev-only** — PAT is exposed in browser memory. PBI Desktop only (PBI Service may fail CORS on `*.azuredatabricks.net`). Status pill flagged warn-level "Direct (dev only)" with feature-disable list in tooltip.
- **Direct mode silently disables**: feedback log, history persistence, supervisor synthesis, Phase 2 (LLM business reason) confidence. All return early without network calls.
- **Node version constraint is enforced**: `genieChatVisual/package.json` declares `>=18 <23`. `build.ps1` refuses Node 23+. Don't loosen this without verifying pbiviz on the new major.
- **AI Insights cache key includes `connectionMode`** — direct vs proxy don't cross-pollute. If a future change makes theme affect Genie output (it shouldn't), bump the cache prefix from `dwd-ai-insights:v1:` to `:v2:`.
- **`stripClarifyingQuestions` only applies on the AI Insights path** (`visual.tsx` insights-stage intake). Chat tab still shows clarifying questions inline — intentional until IDEA-008 lands.
- **Setup screen secrets are author-visible, not vaulted** — PAT/shared-secret fields may be shown in the in-visual setup form with password masking and reveal toggles. This is acceptable for report authors/developers in the current workflow, but production managed-service deployments should prefer proxy-side profiles and avoid echoing proxy-side tokens to the visual.
- **Power BI format pane should become presentation-focused** — do not add new operational config there unless it is a migration bridge. Long-term, operational settings belong in the Setup tab.
