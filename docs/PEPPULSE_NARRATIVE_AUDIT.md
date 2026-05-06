# PepPulse Narrative — Honest Audit (Forum-Prep)

> Brutal alignment check between the executive narrative and what the code actually does. Use this to know what to NOT promise on stage.
>
> **Source:** Beast-mode investigation agent, May 2026.
>
> **Naming note:** earlier drafts referred to the AI Insights authoring cluster (Authoring Mode + Analytics Domain + Custom AI Insights Sections JSON) as "Section B." The Section B audit confirmed that cluster actually lives in **Section A** (`setupStep5.tsx:2547-2754`). Section B is the separate Knowledge Base toggles (chart/stat/reporting rules). All references in this doc and others now use the corrected Section A label.

---

## 1. Verdict per claim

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

## 2. Top 5 demo risks (ranked by likelihood-of-discovery)

1. **Gateway/MCP is a stub but listed as "ready"** — A judge clicking "Gateway" gets Direct-mode behavior silently. Highest risk because it's 1 click away.
2. **"No-code deployment" is overstated** — Adding a new Genie space / OpenAI deployment / Bedrock KB still requires editing `proxy/config.json`. Risk: a "deploy in days" claim invites the "show me from zero" follow-up.
3. **Governance not visible to viewers** — The narrative says "visible to every user" but the header badge was removed. Risk: an exec asks "where do I see scope/RLS posture as a viewer?" — the answer today is "you don't."
4. **Confidence indicator hidden** — Removed from header (`visual.tsx:2601-2606`), now only in Developer Tools modal. Contradicts "trust visible" directly.
5. **70%→99% accuracy is unmeasured** — No eval suite. Risk: a technical audience asks "how do you measure 99%?" and there's no answer.

---

## 3. Strengths the narrative UNDER-sells

1. **Connector architecture is genuinely extensible** — `connectorRegistry.ts` is real "add-a-backend-in-one-file" plumbing. The architecture *enforces* extensibility, doesn't just permit it. Mention "single-file connector adds" by name.
2. **Defense-in-depth security is more layered than claimed** — sanitization at *three* layers: visual (Wave 22 Section C inputs), proxy (token redaction in error bodies), `sqlExecutor.js` (DML keyword blocklist), plus `X-Request-Id` correlation across visual → proxy → Databricks. Enterprise-grade — narrative reduces it to a "badge."
3. **Cache architecture is mature** — Wave 27 two-tier with `${spaceId}|${stageHash}|${schemaHash}|${themeIndependent}` fingerprinting (CLAUDE.md tripwire) means schema/binding drift auto-invalidates. "Instant briefings" is actually true on second-open after a refresh.

---

## 4. Stage advice — what to do differently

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

## 5. Quick wins to ship before the forum (if there's time)

| # | Item | Effort | Closes which gap |
|---|---|---|---|
| 1 | Re-add a small "Scope" pill to the header (read-only, no toggle) showing the current Section H scope summary | half a day | #3 + #4 (governance visibility) |
| 2 | Mark Gateway/MCP option in the Setup dropdown with "(preview)" suffix and disable behind a feature flag | 1 hour | #1 (Gateway misclick) |
| 3 | Add a one-paragraph eval methodology note to `docs/QUALITY_METHODOLOGY.md` — even an honest "we measure structure, not answer correctness; eval suite is on the roadmap" closes the credibility gap | 1 hour | #5 (unmeasured claim) |
| 4 | Wave 31 (config from visual settings) — even a partial v1 closes the "no-code" gap meaningfully | 1-2 days | #2 (proxy config.json edits) |

If the forum is in days, ship #1 + #2 + #3 — they collectively close 4 of the 5 demo risks for less than a day of work.

---

## 6. Bottom-line

The narrative is **directionally right** but **specifically over-promises** on viewer-facing trust signals, backend count, and quality metrics. The strongest evidence in the codebase is for the **connector architecture** and the **defense-in-depth security**. Lead with those; soften the rest. With the three quick wins above, the narrative tightens to honest in under a day.

---

*Audit completed by beast-mode subagent, May 2026. Re-run before each major leadership demo as the codebase evolves.*
