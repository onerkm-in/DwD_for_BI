# UX Re-sequencing Audit — AI Insights / Chat / Setup

> Compiled from beast-mode investigation, May 2026. Identifies feature ordering changes that would meaningfully improve a first-time user's experience.
>
> **Naming note:** the AI Insights authoring cluster (Authoring Mode + Analytics Domain + Custom AI Insights Sections JSON) lives in **Section A** of the Setup tab (`setupStep5.tsx:2547-2754`). Section B is the separate Knowledge Base toggles (chart/stat/reporting rules). Earlier drafts conflated the two — corrected here and in PEPPULSE_NARRATIVE_AUDIT.md and WAVE_32_SPEC.md.

---

## 1. AI Insights tab — stage order

Current order is wired in [visualHelpers.ts:751-812](../genieChatVisual/src/visualHelpers.ts) (HEADLINE+KPI → TRENDS → DRIVERS/RISKS → RECOMMENDED ACTIONS), with an explicit prompt-chain rationale ("WHAT → WHY → SO WHAT") at line 719-723.

| # | Suggestion | Severity | Effort | Risk |
|---|---|---|---|---|
| 1.1 | Keep RECOMMENDED ACTIONS at the bottom. The "WHAT → WHY → SO WHAT" arc is intentional and aligns with the BLUF/inverted-pyramid pattern — but ALSO add a "Jump to Actions" anchor pill in the HEADLINE card. Executives skim HEADLINE then jump; they don't want ACTIONS hijacking the second card before they've seen the trend. | MEDIUM | small | additive |
| 1.2 | Do NOT swap OPPORTUNITIES and ACTIONS. RISKS/OPPORTUNITIES MUST come before ACTIONS — the prompt explicitly enforces "do not restate risks" (line 807). Swapping breaks the prompt chain. | — | — | (don't do) |
| 1.3 | KPI SNAPSHOT collapsible-after-first-view: YES, but persist per-section state in localStorage (reuse the Wave 27 cache key prefix). Default expanded on first load; collapsed thereafter. | HIGH | small | additive |
| 1.4 | View toggle order is data-driven, not curated — see [visualHelpers.ts:1606-1624](../genieChatVisual/src/visualHelpers.ts). Push order is `narrative → chart → table → sql → trace`. That IS frequency-of-use ordered (analyst flow), but `chart` should precede `table` (it does) and `narrative` is correctly first. No change needed. Re-order for the analyst role only if `roleMode==="analyst"` (sql/trace first). | LOW | small | behaviour-changing |

---

## 2. Chat tab — layout

Current top-to-bottom in [visual.tsx:3340-3445](../genieChatVisual/src/visual.tsx): messages → suggestions ("Try asking") → filters → sync-bar → compose. Note: suggestions render BELOW the conversation, not above as commonly assumed.

| # | Suggestion | Severity | Effort | Risk |
|---|---|---|---|---|
| 2.1 | Collapse suggestions + filters into a single "Refine" accordion above compose. Two adjacent chip-rows (lines 3363, 3417) compete for attention and squeeze the conversation. One accordion, default collapsed once `messages.length > 2`. | HIGH | medium | additive |
| 2.2 | Area/intent picker (Performance/Issue/Risk/Opportunity at line 4484) is BURIED inside `WelcomeSection` and disappears the moment the first message arrives. Promote to a persistent compact pill row pinned above compose, OR surface as a slash-menu in the compose bar. | HIGH | medium | behaviour-changing |
| 2.3 | Per-message action ordering: today's order is view-toggle row first, then feedback. The most-likely first action after reading a reply is "is this right?" (👍/👎) or "show me the data" (Table/Chart). Recommended order: **Chart · Table · Copy · 👍 · 👎 · Regenerate · SQL · Trace** — surface high-frequency primary actions left, governance/dev to the right. | MEDIUM | small | behaviour-changing |
| 2.4 | Cycling placeholder hint in compose: YES — rotate every 6s through 3-4 examples derived from the same `latestActions` array already in scope. Use `aria-live="off"` to avoid SR spam. Pause on focus. | MEDIUM | small | additive |
| 2.5 | Space tabs (multi-space) are correctly above messages — keep. But sync-bar (line 3445) sits BELOW the messages and is easy to miss; move next to the space tabs. | LOW | small | behaviour-changing |

---

## 3. Setup tab — section ordering

Current: 0 → A → B → C → H → D → E → F → G ([setupStep5.tsx:2382, 2523, 2982, 3103, 3206, 3369, 3581, 3733, 3881](../genieChatVisual/src/setupStep5.tsx)).

| # | Suggestion | Severity | Effort | Risk |
|---|---|---|---|---|
| 3.1 | Merge Section A (Profile + Identity) into Section 0. They are one user-flow step ("who am I and what features do I want"), and Section A's domain-label feeds the feature toggles' descriptions. | HIGH | medium | behaviour-changing (settings model unchanged, just rendering) |
| 3.2 | Move Section H (SQL Configuration — CTE preamble, forbidden tables) DOWN after F. The H-after-C "governance grouping" rationale is sound for an admin re-visiting Setup, but a first-time user reaches H expecting "next step" and faces CTE syntax. New optimal order: **0+A → B → C → D → E → F → G → H** (essential → multi-space → orchestration → display → developer → advanced SQL). | HIGH | small | behaviour-changing |
| 3.3 | Add a one-line "Essential / Optional / Advanced" divider strip between sections C and D, and between G and H. Pure visual cue, no settings model change. | MEDIUM | small | additive |
| 3.4 | Section G (Genie space sync) is powerful but only meaningful AFTER C (forbidden columns) and D (multi-space) are configured — current placement at the end is correct. Keep. | — | — | (no change) |

---

## Top 3 quick wins for the leadership demo

1. **3.2 — move Section H to the bottom** (small effort, removes the biggest "what is this?" moment in Setup).
2. **2.2 — pin the area/intent picker** above compose (kills the biggest discoverability gap in Chat).
3. **1.3 — collapse KPI SNAPSHOT after first view** (lets HEADLINE + TRENDS dominate the executive's first scroll).

All three are low-risk and additive-leaning, deliverable in one session.

---

*Audit by beast-mode investigation agent, May 2026. No code modified — analysis only.*
