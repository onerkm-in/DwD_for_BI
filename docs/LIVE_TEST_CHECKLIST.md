# Live Test Checklist — Cycles 4–6 Verification

> Hands-on PBI Desktop verification script for everything shipped in Wave 30 cycles 4-6 (May 2026, commits `c73d45b` → `ac19268`). Run through this before the leadership forum demo.
>
> **Estimated time:** 60-90 minutes if every test passes; longer if any fails and you triage.

---

## Setup

1. Open Power BI Desktop.
2. Open `PBI/DwD_PBI_Demo.Report/` (the only active sandbox per CLAUDE.md).
3. Confirm the visual loads — `genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5` should appear with the latest .pbiviz from `dist/`.
4. Start the proxy: `cd proxy && npm start` (in a separate terminal).
5. Probe `http://127.0.0.1:8787/health` — should return `{"ok": true, "profiles": [...]}`.

---

## Cycle 4 — Direct mode hardening + multi-line bubble

### Test 4.1 — PAT shape validation (genie.ts)
**Setup:** Format pane → Connection → switch to **Direct** mode. In the Setup tab, paste an invalid token like `not-a-real-pat`.

**Expected:** Before any network call, an error appears: *"Invalid Databricks PAT shape. Tokens must start with 'dapi'. Re-paste from Databricks > User Settings > Developer > Access tokens."*

**Pass criteria:** ✅ Error appears immediately (no 401 round-trip). ❌ If it goes to network and 401s with a different error.

---

### Test 4.2 — Friendly 401 / 403 mapping
**Setup:** Direct mode. Paste a `dapi`-prefixed but expired/invalid PAT.

**Expected:** Error reads *"Authentication failed. Verify the Databricks PAT is valid, not expired, and has Genie space access."*

**Pass criteria:** ✅ Friendly message; no raw Databricks error body in chat bubble.

---

### Test 4.3 — CORS-aware network error
**Setup:** Direct mode with a host that doesn't exist (e.g., `https://invalid-test-host.cloud.databricks.com`).

**Expected:** Error reads *"Network error or CORS block. If using PBI Desktop, ensure the Databricks host is in the WebAccess allowlist (capabilities.json) and the workspace URL is correct."*

**Pass criteria:** ✅ Helpful CORS guidance, not just "Network error".

---

### Test 4.4 — Multi-line user bubble
**Setup:** Chat tab. Type a question with line breaks (Shift+Enter) — e.g.:
```
What were the
top 5 products
by revenue?
```
Submit.

**Expected:** User bubble shows the text with line breaks preserved (3 lines stacked).

**Pass criteria:** ✅ Visible line breaks. ❌ All collapsed to one line (would mean `white-space: pre-wrap` didn't apply).

---

## Cycle 5 — Setup UX + Insights cache + Proxy security + A11y

### Test 5.1 — Section H validator (no false positives, real warns)
**Setup:** Setup tab → Section H. Test 4 inputs:

a) Paste `WITH scoped AS (SELECT * FROM main.sales)` → no warnings expected.
b) Paste `WITH scoped AS (SELECT * FROM main.sales);` (trailing semicolon) → warn: *"CTE preamble ends with a semicolon. Remove it..."*
c) Paste `SELECT * FROM main.sales` (doesn't start with WITH) → warn: *"CTE preamble should start with WITH..."*
d) Paste `WITH scoped AS (SELECT * FROM main.sales WHERE foo = '{{bar}}')` (undocumented `{{bar}}` token) → warn: *"Unknown template variables: bar. Documented ones are {{role}}, {{user}}, {{viewer}}."*

**Pass criteria:** ✅ All 4 cases trigger correctly. ❌ Validator doesn't fire (was hard-wired to `[]` before cycle 5).

---

### Test 5.2 — Setup dirty badge baseline-aware
**Setup:** Open Setup tab on a fully-configured report. Click "Edit Configuration" but don't change any field.

**Expected:** **No "Unsaved changes" badge appears.** (Before cycle 5, the badge appeared instantly on every open even with no edits.)

**Then:** Change one field (e.g., headerTitle). The badge appears showing "1 field edited".

**Pass criteria:** ✅ Badge silent on no-change open; appears with correct count after one edit.

---

### Test 5.3 — Forbidden-tables truth-in-preview
**Setup:** Setup tab → Section C → forbidden tables. Type:
```
customers, raw pii table, audit_log
```

**Expected:** Preview chip reads *"2 of 3 entries will pass sanitization · 1 dropped"* (because "raw pii table" has spaces and fails the IDENTIFIER_RE regex).

**Pass criteria:** ✅ Truth shown. ❌ Shows raw count "3 table(s) blocked" (cycle-5 fix not active).

---

### Test 5.4 — Multi-space slot trim-on-blur
**Setup:** Setup tab → Section D → Space 2 → AI Workspace ID input. Paste a value with trailing whitespace + NBSP (you can simulate by typing then adding a space at the end, then Tab away).

**Expected:** On blur, the value is silently trimmed.

**Pass criteria:** ✅ Trimmed. ❌ Whitespace preserved.

---

### Test 5.5 — Insights cache schemaHash invalidation
**Setup:** AI Insights tab → run insights. Wait for the 5-stage output to land.

**Then:** In the Visualizations pane, **swap a bound measure** (drop a different measure into the same well). Insights tab should auto-rerun (cache miss because schemaHash changed).

**Pass criteria:** ✅ Insights re-runs (you see the spinner pipeline). ❌ Insights returns instantly with old data (would mean schemaHash didn't bust the cache — the Wave 30 cycle 5 fix is the load-bearing change here).

---

### Test 5.6 — Pacing status during inter-batch pause
**Setup:** AI Insights tab → run insights with a 5-stage configuration. Watch the status text between stages.

**Expected:** Between batches you see "Pacing requests to stay under the workspace rate limit (≈2s pause)…" instead of the previous-stage label staying static.

**Pass criteria:** ✅ Status changes; doesn't look "stuck".

---

### Test 5.7 — Chat composer aria-label
**Setup:** Chat tab. Use Windows Narrator (Ctrl+Win+Enter) and tab to the compose textarea.

**Expected:** Narrator reads *"Ask a question about your data, edit, blank"* (or the sync-mode equivalent), followed by *"Press Enter to send. Press Shift plus Enter to insert a new line."*

**Pass criteria:** ✅ Both pieces announced.

---

### Test 5.8 — Chat conversation live region
**Setup:** Chat tab. Submit a question. Listen with Narrator running.

**Expected:** When the assistant message lands, Narrator announces it (because the gn-chat-area is `role="log" aria-live="polite"`).

**Pass criteria:** ✅ Auto-announce. ❌ Silent until you tab to the new message manually.

---

### Test 5.9 — Forced-colors mode
**Setup:** Windows Settings → Accessibility → Contrast themes → pick "Aquatic" or "Desert" (forces high contrast).

**Expected:** Visual borders, focus outlines, and status dots remain visible. Pills, buttons, modals all have visible 1px CanvasText borders. Status dots (red / amber / green) keep their semantic colors via `forced-color-adjust: none`.

**Pass criteria:** ✅ Everything visible and semantically correct. ❌ Buttons look like flat rectangles indistinguishable from background.

---

## Cycle 6 — Forum-prep quick wins

### Test 6.1 — Gateway "(preview)" suffix
**Setup:** Format pane → Connection mode dropdown.

**Expected:** Gateway/MCP option reads *"Databricks AI Gateway / MCP (preview)"*.

**Pass criteria:** ✅ Suffix present. ❌ Plain "Databricks AI Gateway / MCP" (cycle-6 not deployed).

---

### Test 6.2 — Ghost domains added to dropdown
**Setup:** Setup tab → Section A → Analytics Domain dropdown.

**Expected:** Dropdown includes *Strategic Analysis*, *Financial Analysis*, *Quality / Risk* in addition to the original 12.

**Pass criteria:** ✅ All 15 entries visible.

---

### Test 6.3 — Section name collision warning
**Setup:** Setup tab → Section A → Custom AI Insights Sections JSON. Paste:
```json
[{"name": "TRENDS", "instruction": "test"}]
```
Click Apply.

**Expected:** Validation warning: *"Custom section name TRENDS collides with a universal stage — the rendered output will show two cards with the same title. Rename to avoid duplication."*

**Pass criteria:** ✅ Warning fires. ❌ Silent (collision unguarded — would mean the Wave 30 cycle 6 RESERVED_SECTION_NAMES check didn't land).

---

### Test 6.4 — Viewer-facing Scope pill
**Setup:** Configure Section H with a CTE preamble (e.g., `WITH scoped AS (SELECT * FROM main.sales)`). Save. Open the visual as a viewer (not in Edit mode if possible).

**Expected:** A new "Scoped · SQL prefix" pill appears in the header next to "Connected".

**Pass criteria:** ✅ Pill visible. ❌ No pill (closes the audit "trust visible to viewers" gap).

---

### Test 6.5 — Cold-start aware probing banner
**Setup:** Stop the proxy (`Ctrl+C` in proxy terminal). Refresh the visual. Watch the Setup tab proxy banner.

**Expected:** First 3 seconds: *"Checking proxy…"* — after 3 seconds: *"Waking up the proxy…"* with elapsed counter (e.g., *"4s elapsed"*, *"5s elapsed"*).

**Pass criteria:** ✅ Banner switches at 3s.

---

### Test 6.6 — Broken AI Insights CSV button removed
**Setup:** AI Insights tab → toolbar.

**Expected:** No "⤓ CSV" button in the toolbar (it was hidden in cycle 6 per user feedback).

**Pass criteria:** ✅ Button absent. ❌ Button present (cycle 6 not deployed).

---

### Test 6.7 — Header Icon picker (cycle 3 regression check)
**Setup:** Format pane → Header → Header Icon. Cycle through all 6 options.

**Expected:** Icon updates immediately for chat / sparkle / brain / bolt / chat+sparkle. "None" hides the icon span entirely.

**Pass criteria:** ✅ All 6 work. (Regression test for cycle 3.)

---

### Test 6.8 — Setup access toggle (cycle 1 regression check)
**Setup:** Format pane → Advanced → "Allow Setup tab access" → toggle OFF. View the visual.

**Expected:** Setup tab disappears from the bottom row. Connected pill still works.

**Pass criteria:** ✅ Setup hidden when toggle off; visible when toggle on.

---

## After all tests pass

1. Mark this checklist complete with a one-line entry in HANDOVER.md.
2. If anything failed, file in `FEEDBACK_TRACKER.md` with the test number + observed behavior + repro steps.
3. Re-run the failed tests after a fix lands.

**Demo readiness:** if 6.4 (Scope pill), 6.5 (cold-start banner), 6.1 (Gateway preview), 5.5 (cache schemaHash) all pass, the most-likely demo risks are closed.

---

*Compiled May 2026, post Wave 30 cycle 6.*
