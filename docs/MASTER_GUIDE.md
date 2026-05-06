# PepPulse — Master Guide

> **The pulse of your data.** A Power BI custom visual that embeds a natural-language AI backend (Databricks Genie · Azure OpenAI · AWS Bedrock · Databricks AI Gateway preview · Direct REST) directly inside your reports.

> **This document combines every published reference — feature walkthrough, research-backed taxonomies, honest claim audit, UX recommendations, and roadmap specs — into one master guide.**

> **Generated:** 2026-05-06 · **Latest commit:** see [GitHub repo](https://github.com/onerkm-in/DwD_for_BI)

---

## Contents

1. **Honest narrative audit** — alignment between the executive pitch and what the code actually does. Read this first to know what to promise vs avoid.
2. **Feature walkthrough** — every Setup section, every connection mode, every power feature, with worked examples.
3. **Analytics Domain canonical taxonomy** — research-backed domain list with citations (APQC, Bersin, HIMSS, OECD, OEE.com, Microsoft Fabric, ITIL).
4. **AI Insights Section archetype taxonomy** — 22 canonical archetypes, each cited to original framework author (Minto, Humphrey/SRI, Henderson/BCG, Doerr, McClure, Hughes, Pareto/Juran, Hichert/IBCS, Few).
5. **UX re-sequencing audit** — feature ordering recommendations for AI Insights / Chat / Setup tabs.
6. **Wave 32 spec** — onboarding wizard + recipe library + Authoring Mode UX (~10 dev-days).
7. **Wave 35 spec** — Custom SQL Authoring Mode (~7-8 dev-days).
8. **Section H — SQL Configuration deep dive** — the most differentiated capability, with worked CTE examples.

> **Companion artifacts** (not inlined here): COMPETITIVE_COMPARISON.xlsx (vs Power BI Q&A / Copilot / Tableau Pulse / ThoughtSpot / Looker), PRESENTATION.pptx (16-slide leadership deck). Both available in the same docs/ folder.

---


---

# Part 1 — Honest Narrative Audit

*(Source: `PEPPULSE_NARRATIVE_AUDIT.md`)*

##### PepPulse Narrative — Honest Audit (Forum-Prep)

> Brutal alignment check between the executive narrative and what the code actually does. Use this to know what to NOT promise on stage.
>
> **Source:** Beast-mode investigation agent, May 2026.
>
> **Naming note:** earlier drafts referred to the AI Insights authoring cluster (Authoring Mode + Analytics Domain + Custom AI Insights Sections JSON) as "Section B." The Section B audit confirmed that cluster actually lives in **Section A** (`setupStep5.tsx:2547-2754`). Section B is the separate Knowledge Base toggles (chart/stat/reporting rules). All references in this doc and others now use the corrected Section A label.

---

##### 1. Verdict per claim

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

##### 2. Top 5 demo risks (ranked by likelihood-of-discovery)

1. **Gateway/MCP is a stub but listed as "ready"** — A judge clicking "Gateway" gets Direct-mode behavior silently. Highest risk because it's 1 click away.
2. **"No-code deployment" is overstated** — Adding a new Genie space / OpenAI deployment / Bedrock KB still requires editing `proxy/config.json`. Risk: a "deploy in days" claim invites the "show me from zero" follow-up.
3. **Governance not visible to viewers** — The narrative says "visible to every user" but the header badge was removed. Risk: an exec asks "where do I see scope/RLS posture as a viewer?" — the answer today is "you don't."
4. **Confidence indicator hidden** — Removed from header (`visual.tsx:2601-2606`), now only in Developer Tools modal. Contradicts "trust visible" directly.
5. **70%→99% accuracy is unmeasured** — No eval suite. Risk: a technical audience asks "how do you measure 99%?" and there's no answer.

---

##### 3. Strengths the narrative UNDER-sells

1. **Connector architecture is genuinely extensible** — `connectorRegistry.ts` is real "add-a-backend-in-one-file" plumbing. The architecture *enforces* extensibility, doesn't just permit it. Mention "single-file connector adds" by name.
2. **Defense-in-depth security is more layered than claimed** — sanitization at *three* layers: visual (Wave 22 Section C inputs), proxy (token redaction in error bodies), `sqlExecutor.js` (DML keyword blocklist), plus `X-Request-Id` correlation across visual → proxy → Databricks. Enterprise-grade — narrative reduces it to a "badge."
3. **Cache architecture is mature** — Wave 27 two-tier with `${spaceId}|${stageHash}|${schemaHash}|${themeIndependent}` fingerprinting (CLAUDE.md tripwire) means schema/binding drift auto-invalidates. "Instant briefings" is actually true on second-open after a refresh.

---

##### 4. Stage advice — what to do differently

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

##### 5. Quick wins to ship before the forum (if there's time)

| # | Item | Effort | Closes which gap |
|---|---|---|---|
| 1 | Re-add a small "Scope" pill to the header (read-only, no toggle) showing the current Section H scope summary | half a day | #3 + #4 (governance visibility) |
| 2 | Mark Gateway/MCP option in the Setup dropdown with "(preview)" suffix and disable behind a feature flag | 1 hour | #1 (Gateway misclick) |
| 3 | Add a one-paragraph eval methodology note to `docs/QUALITY_METHODOLOGY.md` — even an honest "we measure structure, not answer correctness; eval suite is on the roadmap" closes the credibility gap | 1 hour | #5 (unmeasured claim) |
| 4 | Wave 31 (config from visual settings) — even a partial v1 closes the "no-code" gap meaningfully | 1-2 days | #2 (proxy config.json edits) |

If the forum is in days, ship #1 + #2 + #3 — they collectively close 4 of the 5 demo risks for less than a day of work.

---

##### 6. Bottom-line

The narrative is **directionally right** but **specifically over-promises** on viewer-facing trust signals, backend count, and quality metrics. The strongest evidence in the codebase is for the **connector architecture** and the **defense-in-depth security**. Lead with those; soften the rest. With the three quick wins above, the narrative tightens to honest in under a day.

---

*Audit completed by beast-mode subagent, May 2026. Re-run before each major leadership demo as the codebase evolves.*



---

# Part 2 — Feature Walkthrough

*(Source: `FEATURE_GUIDE.md`)*

##### Feature Guide — AI Assistant for Power BI

> A plain-English walkthrough of every feature in the visual, with worked examples. Aimed at report authors, demo presenters, and anyone evaluating the tool.
>
> **Last updated:** 2026-05-06 (Wave 30)

---

##### What this is in one paragraph

A Power BI custom visual that embeds a **natural-language AI backend** directly inside a Power BI report. Viewers either let it auto-generate descriptive analytics on whatever data is bound to the visual (the **AI Insights** tab) or ask their own questions in plain English (the **Chat** tab). The visual is **backend-agnostic** — it can connect to Databricks Genie (one of the supported backends today), Databricks AI Gateway (MCP), Azure OpenAI, or AWS Bedrock. The same Setup tab + Insights pipeline + Chat experience work identically across backends; only the connection routing changes.

---

##### The two tabs

##### AI Insights (default landing tab)
When the visual loads, it auto-runs a 5-stage pipeline:
1. **HEADLINE** — the one-sentence "what's the story"
2. **KPI SNAPSHOT** — top metrics with trend arrows
3. **TRENDS** — what changed period over period
4. **OPPORTUNITIES** — actionable findings
5. **RECOMMENDED ACTIONS** — imperative-verb next steps

Result is **cached for 30 min** so navigating away and back doesn't re-burn Genie calls.

##### Chat
Free-form Q&A. Viewer types a question, gets back a narrative + table + chart + SQL + trace (toggleable views). Conversation persists across the session.

---

##### Connection modes

The visual supports four production-wired connection modes plus one preview mode. Pick one based on where your AI backend lives. All production modes expose the same Chat + AI Insights experience to the viewer:

| Mode | Backend | Status | What it is | When to use |
|---|---|---|---|---|
| **Direct** | Databricks Genie | ✅ Production | Browser → Databricks REST with your PAT | Lab / dev only — token sits in the .pbix |
| **Proxy** | Databricks Genie | ✅ Production | Local Express proxy at `127.0.0.1:8787` brokers calls | **Default for production** — secrets stay server-side, CORS bypass, profile routing |
| **Azure OpenAI** | Azure OpenAI | ✅ Production | Azure OpenAI endpoint with your grounding data | Non-Databricks LLM with your data |
| **AWS Bedrock** | Bedrock Knowledge Base | ✅ Production | Bedrock RetrieveAndGenerate / InvokeModel | Same idea, AWS side |
| **Gateway (MCP)** | Databricks AI Gateway | 🟡 Preview (descriptor present, end-to-end wiring in flight — see [GATEWAY_MCP.md](GATEWAY_MCP.md)) | AI Gateway endpoint with MCP tool calls | Org has standardized on AI Gateway — wait for full wiring before production use |

Switching between **production** modes is a Setup-tab change, not a code change. The visual takes care of the request shape, response normalization, and error mapping per backend.

---

##### Setup tab — section by section

The Setup tab opens when you click the gear / Connected pill. Each section is collapsible. Status pills (green = configured, yellow = optional, red = needs attention) sit on every section header.

##### Section 0 — Connection
**What:** Pick one of the five connection modes (above) and fill in the host + auth for that backend.

**Example:** For the Proxy mode (Databricks Genie via local proxy) you fill in `apiBaseUrl: http://127.0.0.1:8787` and a `proxyKey` (the shared key). For Azure OpenAI you fill in the endpoint URL + deployment name + key. The Setup tab reveals only the fields the chosen backend needs.

**Why it matters:** This is the only section the visual *requires* to function. Switching backends later is a single dropdown change.

---

##### Section A — Profile & Identity
**What:** Pick which AI workspace (Genie space, Bedrock KB, Azure deployment, etc.) to talk to. Optionally bind a User Role measure for per-viewer personalization.

**Example:** For Databricks Genie, set `spaceId` to your Sales Genie space and `assistantProfile` to "sales" so the proxy routes correctly. For Azure OpenAI, set the deployment name. Bind your model's `Current User Role` measure to the User Role data role. Now answers reflect "you" — your region, your team — regardless of which backend serves them.

**Why it matters:** This is what makes one report personalized to many viewers without per-user setup, on any backend.

---

##### Section A — AI Insights authoring (Authoring Mode + Analytics Domain + Custom Sections)
**What:** Choose how the AI Insights output is authored. Three modes today (Preset / AI-assisted / Custom JSON); a fourth (Custom SQL) ships in Wave 35. Pick an **Analytics Domain** that anchors vocabulary across the universal stages. Optionally add **custom sections** between TRENDS and RISKS.

> **Naming note:** earlier docs and screenshots referred to this cluster as "Section B." It actually lives in **Section A · AI Insights — authoring** (`setupStep5.tsx:2547-2754`). Section B is the separate Knowledge Base toggles (chart/stat/reporting rules). Both can exist; check the heading carefully.

##### Analytics Domain dropdown
The bundled list today exposes 12 entries; we recommend expanding to 18 canonical domains (research-backed in [ANALYTICS_DOMAIN_TAXONOMY.md](ANALYTICS_DOMAIN_TAXONOMY.md)). Below is the recommended canonical taxonomy with citations:

| # | Domain | Plain English | Typical KPIs | Source |
|---|---|---|---|---|
| 1 | **Sales Performance** | Pipeline, bookings, win-rate by segment / region | Bookings, Win Rate, ACV, Pipeline Coverage, Quota Attainment | Power BI / ThoughtSpot template galleries |
| 2 | **Marketing Funnel & Demand Gen** | Top-of-funnel through MQL/SQL conversion, channel ROI | MQL→SQL %, CPL, CAC, ROAS, Funnel Velocity | Tableau templates; coupler.io 2026 catalog |
| 3 | **Customer Success & Retention** | Health scores, churn, NRR/GRR, expansion plays | NRR, GRR, Logo Churn, NPS, Health Score | Modern SaaS taxonomy |
| 4 | **Financial Performance (Reporting)** | Backwards-looking P&L, cash, balance-sheet | Revenue, Gross Margin %, EBITDA, DSO, Operating Cash Flow | Corporate Finance Institute |
| 5 | **FP&A — Planning & Forecasting** | Forward-looking budget/forecast, variance, scenarios | Budget Variance %, Forecast Accuracy, Run-Rate, Plan-to-Actual | Apliqo FP&A KPIs |
| 6 | **Supply Chain & Logistics Performance** | OTIF, lead time, inventory health, supplier risk | OTIF %, On-time Ship %, Stock-out Rate, Inventory Days | APQC Process Classification Framework |
| 7 | **Manufacturing & OEE** | Production efficiency: Availability × Performance × Quality | OEE %, Availability, Performance, Quality, Throughput | OEE.com / Lean Production |
| 8 | **Retail & E-Commerce** | Same-store sales, basket, conversion, returns, discount mix | Same-store Sales %, AOV, Conversion Rate, Return Rate | Power BI retail templates |
| 9 | **People & Workforce Analytics** | Workforce composition, attrition, hiring funnel, engagement | Attrition %, Time-to-Fill, Engagement Score, Internal Mobility % | Josh Bersin |
| 10 | **Healthcare Operations** | Bed pressure, length of stay, readmission, ER flow | ALOS, Readmission Rate, Bed Occupancy %, ER Wait Time | HIMSS Analytics; insightsoftware |
| 11 | **Risk, Audit & Compliance** | Control effectiveness, audit findings, regulatory KPIs | Open Audit Findings, Loss Event Rate, Compliance Coverage % | McKinsey corporate-functions analytics |
| 12 | **IT Service Management (ITSM)** | Incident, change, problem, service-desk — ITIL 4 aligned | MTTR, MTTA, Change Success Rate, FCR, SLA Attainment | ITIL 4 |
| 13 | **ESG & Sustainability** | Environmental / social / governance, GRI/SASB/TCFD aligned | Scope 1/2/3 Emissions, Energy Intensity, Diversity Ratio | OECD ESG review (2025) |
| 14 | **Education & Student Outcomes** | Enrolment, persistence, attainment, equity gaps | Enrolment Yield, Persistence, Graduation Rate, Equity Gap | EDUCAUSE / NCES |
| 15 | **Public Sector & Government Services** | Citizen-service performance, program outcomes, public-finance | Service Wait Time, Program Take-Up, Cost per Citizen Served | OECD / APQC PCF |
| 16 | **Strategic Analysis (SWOT / BCG / Pareto)** | Cross-domain strategic frames over bound metrics | SWOT counts, BCG quadrant mix, 80/20 concentration | Multiple (see Section archetypes below) |
| 17 | **Financial Analysis (Variance / Bridge)** | Decompose period change into volume/mix/margin/FX | Volume / Price / Mix Variance, FX Effect, Profit Bridge $ | IBCS + FTI Consulting PVM |
| 18 | **Quality, Risk & Anomaly Detection** | Statistical outliers, defect rates, control-chart monitoring | Defect Rate, Z-score Outliers, Control-Chart Breaches, Cpk | Six Sigma / SPC |

**Caveat:** Today only 12 are in the dropdown; 6 are recommended additions. Three "ghost" domains (Strategic Analysis / Financial Analysis / Quality / Risk) are silently injected by the preset library but missing from the dropdown — fix planned.

##### Custom AI Insights Sections (preset library)
Each preset is a JSON template that injects custom sections between TRENDS and RISKS. The bundled library has 17 presets today; we recommend a 22-archetype canonical library (research-backed in [INSIGHTS_SECTION_TAXONOMY.md](INSIGHTS_SECTION_TAXONOMY.md)). Highlighted archetypes:

| # | Archetype | Answers | Origin / Framework | Citation |
|---|---|---|---|---|
| 1 | **BLUF Headline** | "What's the verdict in one sentence?" | U.S. military comms; popularized by Animalz | BLUF (Bottom Line Up Front) |
| 2 | **Pyramid Recommendation** | "What's the answer + 3 reasons?" | Barbara Minto, *The Minto Pyramid Principle* (1987) | McKinsey standard |
| 3 | **SCQA Brief** | Situation / Complication / Question / Answer | Minto, applied to introductions | McKinsey standard |
| 4 | **SWOT (Quantified)** | "Where are we strong / weak / exposed?" | Albert Humphrey, SRI / Stanford, 1960s | TAPP project |
| 5 | **BCG Growth-Share Matrix** | "Invest, milk, fix, kill?" | Bruce Henderson, BCG, 1970 | "The Product Portfolio" |
| 6 | **Eisenhower / Urgent-Important** | "Do, schedule, delegate, drop?" | Dwight Eisenhower 1954; Stephen Covey 7 Habits (1989) | Covey |
| 7 | **RICE Score** | "Which initiatives win the race?" | Sean McBride, Intercom, 2016 | Intercom blog |
| 8 | **OKR Scorecard** | "Are we on track against objectives?" | Andy Grove, Intel; coined by John Doerr | Doerr, *Measure What Matters* (2018) |
| 9 | **North Star Metric Tracker** | "Is our one number moving?" | Sean Ellis (coined "growth hacking") | Amplitude (formalization) |
| 10 | **AARRR / Pirate Metrics** | "Where in the funnel are users leaking?" | Dave McClure, 500 Startups, 2007 | Ignite Seattle deck |
| 11 | **RFM Segmentation** | "Which customers to retain / win-back / prune?" | Arthur Hughes, *Strategic Database Marketing* (1994) | Direct-marketing roots 1930s |
| 12 | **Pareto 80/20** | "Which few drive the many?" | Vilfredo Pareto (1896); applied to QC by Joseph Juran (1941) | Juran Institute |
| 13 | **Variance Bridge / Waterfall** | "What drove the change vs prior?" | FP&A standard; PVM decomposition | FTI Consulting / Zebra BI / IBCS |
| 14 | **Anomaly Z-Score** | "What's statistically unusual?" | Statistical process control (Shewhart, Western Electric rules 1956) | Modern monitoring/alerting |
| 15 | **Cohort Retention Grid** | "Are newer cohorts retaining better?" | Cohort analysis literature; Eric Ries *Lean Startup* (2011) | Amplitude Behavioral Cohorts |
| 16 | **MoSCoW Prioritization** | "Must / Should / Could / Won't?" | Dai Clegg, Oracle UK, DSDM Atern (1994) | DSDM |
| 17 | **NPS Driver Decomposition** | "What's lifting / dragging promoter score?" | Fred Reichheld, *The Ultimate Question* (2006) | Bain |
| 18 | **Risk Heatmap** | "Likelihood × impact?" | COSO ERM (2004), ISO 31000 (2009) | Standards orgs |
| 19 | **OKR-style Decision Focus** | "Top 3 decisions this period?" | Hybrid Pyramid Principle + OKR cadence | Composite |
| 20 | **IBCS Notation Summary** | "Single chart-grade comparison row" | Rolf Hichert, IBCS Association | SUCCESS rules |
| 21 | **Loss-Maker Drilldown** | "Which items destroy profit?" | Merchandising practice; BCG Dogs cousin | Composite |
| 22 | **Geographic Heatmap Summary** | "Where does the map concentrate?" | Stephen Few, *Information Dashboard Design* (2006) | At-a-glance principle |

**Caveat — hardcoded values to parameterize:**
- `swot-analysis` preset has `>$5,000` profit-drop threshold + `15% / 5% / 20% / 10%` margin/growth thresholds (`insightsPresetLibrary.ts:178-181`) — currency-locked, dataset-agnostic; will be parameterized as `params.materialityCurrency` + `params.materialityValue` etc. in Wave 32 recipe library work.
- `pareto-8020` has `>20% revenue drop` (line 216) → `params.atRiskThresholdPct`.
- `anomaly-detection` has `z>2` / `z>1.5` (lines 237-239) → `params.zScoreThreshold`.
- `bcg-matrix` has `margin>15%` divest floor (line 193) → `params.divestMarginFloorPct`.
- 5 `superstore-*` presets are dataset-coupled (Furniture/Office Supplies/Technology/Central/East/South/West baked into prose) — will be renamed with `demo-` prefix; old IDs remain as deprecated aliases for ≥1 release (Wave 27 cache-key tripwire).

**Missing archetypes:** 5 canonical archetypes are not in the bundled library today and ship in Wave 32 — `bluf-headline`, `pyramid-recommendation`, `okr-scorecard`, `north-star`, `aarrr-pirate-metrics`. (Notably, there is no Marketing Funnel preset today; the only "funnel" today is the HIRING FUNNEL section inside the `hr-workforce` preset.)

##### Section B — Knowledge Base (chart / stat / reporting rules)
**What:** Toggles that govern how Genie should think about your data — chart conventions, statistical defaults, reporting standards. Shared across all stages.

**Example:** Toggle "Use IBCS variance notation" → all variance bridges in TRENDS and Variance sections use the IBCS SUCCESS rules colors and ▲/▼ glyphs.

**Why it matters:** Set once, applies everywhere — eliminates per-section repetition.

---

##### Section C — Runtime Scope (governance)
**What:** Soft governance layer — forbidden columns, mandatory row filter, read-only enforcement. These get **prepended to every AI request** as a scope prefix, regardless of backend.

**Example:** Set forbidden columns to `email, phone, ssn`. Now when a viewer asks "show me top 10 customers", the AI's answer omits the PII columns even though they exist in the table. This is a *prompt-level* guardrail — the underlying data platform's RBAC still owns the hard line.

**Why it matters:** Defense in depth. The sanitization layer ensures these inputs can't be subverted by prompt injection.

---

##### Section D — Multi-workspace slots (1-4 AI workspaces)
**What:** Configure up to 4 AI workspaces — Customer / HSE / Sales / Operations etc. Each slot has its own label, profile, workspace ID, optional host override. Most useful with Databricks Genie multi-space, but the slot model works with any backend that supports per-domain workspaces.

**Example:** A leadership report can show 4 tabs: one per business domain. Each viewer's question routes to the right workspace, no domain bleed.

**Why it matters:** Lets one visual serve cross-functional teams without 4 separate visuals.

---

##### Section E — Supervisor (orchestration)
**What:** Either point at a remote orchestration agent (e.g. Databricks Mosaic AI Supervisor) OR rely on the proxy's local "fuse" step that synthesizes answers from multiple workspaces (cheaper alternative, works across any backend mix).

**Example:** Viewer asks *"How is the business doing?"* — supervisor calls Sales, HSE, and Customer workspaces in parallel, then synthesizes: "Sales is up 12% but HSE incidents rose; customer NPS held flat." One unified answer instead of 3 separate ones.

**Why it matters:** The killer feature for executives who don't want to switch tabs.

---

##### Section F — Backend orchestration (cost & policy)
**What:** Per-stage timeout, retry policy, batch sizing, rate-limit pacing. Most authors leave defaults.

**Why it matters:** Tunable for high-traffic reports.

---

##### Section G — Workspace sync
**What:** Push your visual's local workspace metadata (sample questions, glossary, instructions) UP to the AI platform, or pull theirs DOWN. Currently wired for Databricks Genie; same shape works for any backend that exposes a workspace metadata API.

**Example:** You've curated 20 great sample questions in the visual. Click "Push to AI workspace" — they appear in the native Databricks Genie UI for everyone in your org. Now the work is reusable beyond Power BI.

**Why it matters:** Closes the loop between report-author work and the underlying AI platform — your governance work doesn't get trapped in the visual.

---

##### Section H — SQL Configuration (the powerhouse)
**What:** A SQL CTE preamble + forbidden-tables list + RLS hint toggle. The CTE gets prepended to every AI request as the *only* dataset the AI sees. Most powerful with SQL-grounded backends like Databricks Genie; the forbidden-tables list works across all backends as a name-blocking guardrail.

**Worked example — pre-filter to East-region sales only:**

CTE Preamble:
```sql
WITH scoped_sales AS (
  SELECT * FROM main.sales.transactions WHERE region = 'East'
)
```

Now when the viewer asks *"What were sales last quarter?"*, Genie writes:
```sql
SELECT SUM(amount) FROM scoped_sales WHERE quarter = 'Q1 2026'
```

Genie cannot see the un-scoped table — it's not in its context.

**Worked example — RLS via `{{role}}`:**
```sql
WITH scoped_sales AS (
  SELECT * FROM main.sales.transactions WHERE region = '{{role}}'
)
```
Toggle "RLS Hint" ON. The visual replaces `{{role}}` with the viewer's bound User Role measure at runtime. Each viewer sees their own region's data with zero per-user setup.

**Why it matters:**
- **Cost control** — pre-filter cuts data Genie reasons over
- **PII safety** — table blacklist + Wave 22 sanitization moat
- **Per-viewer scoping** — `{{role}}` injection without Unity Catalog config

**What it is NOT:** A replacement for Unity Catalog RLS — that's still your hard fence. Section H is the prompt-layer guardrail.

Full doc: [SECTION_H_SQL_CONFIGURATION.md](SECTION_H_SQL_CONFIGURATION.md).

---

##### Power features (the demo gold)

##### Multi-workspace sync mode
**What:** Toggle on the Chat tab — your question fans out to all configured workspaces simultaneously, side-by-side panes show each one's answer. Workspaces can be on the same backend (e.g., 4 Databricks Genie spaces) or even mixed across backends.

**Example:** Ask *"Top 5 issues this week"* across Sales / HSE / Customer panes. Three perspectives, one click.

---

##### Compare mode (AI Insights)
**What:** Side-by-side AI Insights for two scopes (e.g., East vs West region, Q1 vs Q4).

**Example:** Set Compare to "Region: East vs West". Insights tab now shows two columns. Yellow highlights call out the largest deltas.

---

##### Supervisor mode
Already covered in Section E — orchestrates 3-4 workspaces and returns one synthesized answer with a confidence score.

---

##### Confidence score
**What:** Every answer gets a 0-100 score with a business-language reason ("Numbers reconcile across breakdowns" / "Source SQL hit a single fact table" / etc.). Asynchronous — doesn't block render.

**Example:** "Sales answer: 84% confidence — high alignment between the totals and the breakdowns." Builds viewer trust.

---

##### Confidence panel
Click the confidence pill to open a session-wide log of every score with reasons. Spot patterns ("supervisor mode answers consistently lower than single-workspace" → maybe revisit fusion prompt).

---

##### Governance & security

| Layer | What it does |
|---|---|
| **Wave 22 sanitization** | Strips control chars, blocks DML keywords, escapes template variables in every Section C input. The prompt-injection moat. |
| **Section C runtime scope** | Soft prompt-level governance (forbidden columns, row filter, read-only). |
| **Section H SQL Configuration** | CTE pre-filter + forbidden tables. The data-shape guardrail. |
| **Wave 28 PII redaction** | Proxy strips emails, phone numbers, tokens from feedback logs and error messages. |
| **Direct-mode error redaction** | Even in Direct mode, error messages are sanitized before reaching the chat bubble — no PAT leaks. |
| **Setup access toggle** | `setupAccessEnabled` hides the Setup tab from non-author viewers. **Defaults to OFF — viewers cannot see the security posture inline.** Authors who want viewers to see scope/governance posture must turn this on, which exposes the full Setup tab; alternatively, surface scope context inside report-level annotations. (See HOTSPOT in `docs/PEPPULSE_NARRATIVE_AUDIT.md`.) |

---

##### Performance features

| Feature | What it does |
|---|---|
| **AI Insights cache** | 30-min TTL, two-tier (memory + localStorage). Cache key includes a schema fingerprint so swapping bound fields invalidates correctly. |
| **Lazy-loading** | Compare-mode panel and SQL formatter (~80 KB) load on demand, keeping the .pbiviz under 250 KB. |
| **Inter-batch pacing** | Insights stages run in pairs with a 2-second pause between batches to stay under per-backend rate limits (e.g., Databricks' 5 req/min/workspace). UI surfaces "Pacing requests…" so it doesn't look stuck. |
| **Adaptive long-poll** | Long-running queries poll back off intelligently as they take longer. |
| **HTTP keep-alive** | Proxy reuses upstream connections — saves ~200ms per request. |

---

##### Customization

| Feature | What it does |
|---|---|
| **Theme** | Auto-picks light/dark from Power BI; respects your report color palette via CSS custom properties. |
| **Header toggle** | `showHeader` hides the entire visual header strip when you want the visual to feel native to the canvas. |
| **Header Icon picker** | 6 inline-SVG presets (chat / sparkle / brain / bolt / chat+sparkle / none). Default = chat+sparkle. |
| **Compact mode** | Auto-tightens padding when the visual is sized small. |
| **UI scale** | Manual override for compact / standard / comfortable density. |

---

##### Author tools (the gear modal)

| Tool | Use it for |
|---|---|
| **Diagnostics** | See exactly what context + filters + role get sent to the AI backend on the next call. Trim noise here. |
| **Session Log** | Every API call, error, retry, cache hit/miss. Exportable. |
| **Test Connection** | One-click connectivity probe. |
| **Test Question** | Sends a lightweight validation question end-to-end. |
| **Proxy Health** | Live status of your proxy. |
| **Reset Defaults (per section)** | Roll back any section without touching others. Confirmation modal so misclicks don't erase work. |

---

##### What's coming next

Roadmap items being planned:
- **Wave 31** — Single source of truth for config (visual settings push to proxy via inline headers, no manual config.json sync)
- **Wave 32** — First-time setup wizard + recipe library + one-click "Test my whole config" + Authoring Mode mode-aware progressive disclosure (so picking AI-assisted promotes "Suggest from data" to position 2 and hides the manual JSON editor by default). See [WAVE_32_SPEC.md](WAVE_32_SPEC.md).
- **Wave 33** — Dark mode parity sweep + viewer-facing scope/governance pill (closes the "trust visible to viewers" gap surfaced in [PEPPULSE_NARRATIVE_AUDIT.md](PEPPULSE_NARRATIVE_AUDIT.md)) + trend-pill consistency fix (▲/▼/▬ + colors flow uniformly across HEADLINE / TRENDS / tables / KPI tiles, with neutral fallback when no prior-period delta)
- **Wave 34** — Multi-source AI workspace support
- **Wave 35 — Custom SQL Authoring Mode** — fourth Authoring Mode where each section is a direct SQL query (deterministic KPIs, no AI variance). Stacks with Section H CTE governance. Killer for regulatory / financial-close numbers that must be exact. ~7 dev-days. See [WAVE_35_SPEC.md](WAVE_35_SPEC.md).
- **Azure App Service** deployment template (proxy in the cloud, secrets in Key Vault, Managed Identity for auth)

---

##### Cross-references

- [REPORT_AUTHOR_GUIDE.md](REPORT_AUTHOR_GUIDE.md) — author checklist + prompt engineering best practices
- [SECTION_H_SQL_CONFIGURATION.md](SECTION_H_SQL_CONFIGURATION.md) — full Section H reference with 8-row coverage matrix
- [ARCHITECTURE_DESIGN.md](ARCHITECTURE_DESIGN.md) — system topology + cost ladder + security tiers
- [MULTI_GENIE_SPACES_SETUP.md](MULTI_GENIE_SPACES_SETUP.md) — multi-space deep dive
- [GATEWAY_MCP.md](GATEWAY_MCP.md) — AI Gateway / MCP transport (preview status)
- [HANDOVER.md](../HANDOVER.md) — chronological session-by-session shipment log

**Forum-prep package (added May 2026):**
- [PEPPULSE_NARRATIVE_AUDIT.md](PEPPULSE_NARRATIVE_AUDIT.md) — honest alignment check between executive narrative and what the code does
- [WAVE_32_SPEC.md](WAVE_32_SPEC.md) — onboarding wizard + recipe library + Authoring Mode UX + parameterized presets (~10 dev-days)
- [WAVE_35_SPEC.md](WAVE_35_SPEC.md) — Custom SQL Authoring Mode (~7-8 dev-days)
- [UX_RESEQUENCING_AUDIT.md](UX_RESEQUENCING_AUDIT.md) — feature ordering recommendations for AI Insights / Chat / Setup
- [ANALYTICS_DOMAIN_TAXONOMY.md](ANALYTICS_DOMAIN_TAXONOMY.md) — research-backed canonical Domain list (18 entries with citations: APQC PCF, Gartner, IBCS, Microsoft Fabric Industry Solutions, Bersin People Analytics, OECD ESG, ITIL 4)
- [INSIGHTS_SECTION_TAXONOMY.md](INSIGHTS_SECTION_TAXONOMY.md) — research-backed canonical Section archetype library (22 entries with citations: Minto Pyramid, BLUF, SWOT/Humphrey, BCG/Henderson, OKR/Doerr, AARRR/McClure, RFM/Hughes, Pareto/Juran, IBCS/Hichert, Few)
- [COMPETITIVE_COMPARISON.csv](COMPETITIVE_COMPARISON.csv) / [.xlsx](COMPETITIVE_COMPARISON.xlsx) — vs Power BI Q&A, Copilot, Tableau Pulse, ThoughtSpot, Looker, Databricks standalone
- [PRESENTATION.pptx](PRESENTATION.pptx) — leadership deck

---

*Questions or gaps? Open an issue or ping the maintainer.*



---

# Part 3 — Analytics Domain Canonical Taxonomy

*(Source: `ANALYTICS_DOMAIN_TAXONOMY.md`)*

##### Analytics Domain Taxonomy — Recommendation

> Research-backed proposal for the canonical "Analytics Domain" preset list exposed by the AI Insights Section A picker.
> Source of truth today: `genieChatVisual/src/setupStep5.tsx:46-59` (`DOMAIN_PRESETS`) and `genieChatVisual/src/insightsPresetLibrary.ts` (preset bundles).
> Author: deep-research analyst pass, 2026-05-06.

##### Executive summary

- **The list is bigger than the README implies.** The shipped `DOMAIN_PRESETS` array already exposes 12 entries (not 3), but the visible "famous" trio (Sales / Supply Chain / Hospital) is what gets cited in hint text and examples. The real gap is *consistency of naming* across the array, the prompt-hint copy, and the bundled preset libraries.
- **Most labels are close to industry-standard but a few drift.** "Hospital Operations" should align with Arcadia/insightsoftware/HIMSS convention as **Healthcare Operations** (with Hospital Operations kept as an alias). "Operations & Logistics" duplicates "Supply Chain Operations" and should be renamed **Logistics & Distribution** or merged. "Public Sector Programs" is non-standard — APQC, Gartner and vendor templates use **Public Sector / Government Services**.
- **Six high-demand domains are missing.** FP&A (separate from "Financial Performance"), Marketing Funnel / Demand Gen, Risk & Compliance, IT Service Management (ITSM), Manufacturing OEE, and ESG / Sustainability are recurring asks in vendor templates (Microsoft Fabric, Power BI, Tableau, ThoughtSpot) and in McKinsey/Gartner functional taxonomies. Adding these is addition-only — no removal of existing labels needed for backward compatibility of saved settings.

##### Current state inventory

Every preset shipped today, with runtime effect:

| # | Label | Where defined | Runtime behaviour |
|---|---|---|---|
| 1 | Sales Performance | `setupStep5.tsx:47` | Vocabulary anchor in `buildInsightsStagePrompts`. Bundled `sales-performance` preset (`insightsPresetLibrary.ts:43-53`). |
| 2 | Marketing Analytics | `setupStep5.tsx:48` | Label only. No bundled preset. |
| 3 | Operations & Logistics | `setupStep5.tsx:49` | Label only; semantically overlaps #4. No bundled preset. |
| 4 | Supply Chain Operations | `setupStep5.tsx:50` | Bundled custom-section + metric-direction presets (`insightsPresetLibrary.ts:25-31, 67-77`). |
| 5 | Customer Success | `setupStep5.tsx:51` | Bundled `customer-health` + `rfm-segmentation` (`insightsPresetLibrary.ts:55-65, 197-207`). |
| 6 | Financial Performance | `setupStep5.tsx:52` | Bundled `finance-budget` (`insightsPresetLibrary.ts:103-113`). |
| 7 | HR Analytics | `setupStep5.tsx:53` | Bundled `hr-workforce` (`insightsPresetLibrary.ts:91-101`). |
| 8 | Hospital Operations | `setupStep5.tsx:54` | Bundled `hospital-operations` + `healthcare-hospital-ops` (`insightsPresetLibrary.ts:32-38, 79-89`). |
| 9 | Retail Performance | `setupStep5.tsx:55` | Bundled `retail-sales` + four `superstore-*` presets (`insightsPresetLibrary.ts:18-24, 115-171`). |
| 10 | Manufacturing Quality | `setupStep5.tsx:56` | Label only. No bundled preset. |
| 11 | Education Analytics | `setupStep5.tsx:57` | Label only. No bundled preset. |
| 12 | Public Sector Programs | `setupStep5.tsx:58` | Label only. No bundled preset. |
| — | Custom text | `setupStep5.tsx:982-987` | Free-text input; verbatim vocabulary anchor. |

Domains referenced inside `insightsPresetLibrary.ts` but absent from `DOMAIN_PRESETS`: **Strategic Analysis** (SWOT/BCG/Pareto, lines 176/188/212), **Financial Analysis** (Variance, line 223), **Quality / Risk** (Anomaly, line 235).

Tripwire: when an `insightsPresetLibrary.ts` preset is applied and `insightsDomain` is blank, `CustomSectionPresetPicker` (`setupStep5.tsx:1042`) writes the preset's `domain` verbatim — including the three labels above that the dropdown does not list. Worth fixing as part of taxonomy normalisation.

##### Recommended canonical list

Sorted roughly by likelihood of executive demand. "Source of name" notes the most authoritative external label; "Change vs today" flags whether our existing label needs editing.

| # | Canonical label | One-line description | Typical KPIs (3–5) | Source of name | Change vs today |
|---|---|---|---|---|---|
| 1 | **Sales Performance** | Pipeline, bookings, win-rate, segment/region revenue. | Bookings, Win Rate, ACV, Pipeline Coverage, Quota Attainment | [4][9] | Keep. |
| 2 | **Marketing Funnel & Demand Gen** | Top-of-funnel through MQL/SQL conversion, channel ROI. | MQL→SQL %, CPL, CAC, ROAS, Funnel Velocity | [3][4] | Rename from "Marketing Analytics" (keep alias). |
| 3 | **Customer Success & Retention** | Health scores, churn, NRR/GRR, expansion plays. | NRR, GRR, Logo Churn, NPS, Health Score | [4][9] | Rename from "Customer Success"; add NRR/GRR vocabulary. |
| 4 | **Financial Performance (Reporting)** | Backwards-looking P&L, cash, balance-sheet for accounting. | Revenue, Gross Margin %, EBITDA, DSO, Operating Cash Flow | [6] | Keep. Distinguish from FP&A. |
| 5 | **FP&A — Planning & Forecasting** | Forward-looking budget/forecast, variance, scenario planning. | Budget Variance %, Forecast Accuracy, Run-Rate, Plan-to-Actual | [6] | **NEW** — most-requested miss. |
| 6 | **Supply Chain & Logistics Performance** | OTIF, lead time, inventory health, supplier risk. | OTIF %, On-time Ship %, Stock-out Rate, Inventory Days, Forecast Accuracy | [10] | Rename "Supply Chain Operations"; **merge** "Operations & Logistics" in (alias both). |
| 7 | **Manufacturing & OEE** | Production efficiency on OEE = Availability × Performance × Quality. | OEE %, Availability, Performance, Quality, Throughput | [7] | Rename "Manufacturing Quality" — Quality is one OEE pillar, not the domain. |
| 8 | **Retail & E-Commerce** | Same-store sales, basket, conversion, returns, discount mix. | Same-store Sales %, AOV, Conversion Rate, Return Rate, Discount % | [4] | Rename "Retail Performance" to cover digital channel. |
| 9 | **People & Workforce Analytics** | Workforce composition, attrition, hiring funnel, engagement. | Attrition %, Time-to-Fill, Engagement Score, Internal Mobility % | [11] | Rename "HR Analytics" — "People Analytics" is the post-2018 standard term. |
| 10 | **Healthcare Operations** | Bed pressure, length of stay, readmission, ER flow, cost per discharge. | ALOS, Readmission Rate, Bed Occupancy %, ER Wait Time, Cost per Discharge | [12] | Rename "Hospital Operations" (keep as alias for facility-only setups). |
| 11 | **Risk, Audit & Compliance** | Control effectiveness, audit findings, incident exposure, regulatory KPIs. | Open Audit Findings, Loss Event Rate, Compliance Coverage %, Risk Score | [14] | **NEW** — universal in enterprise template galleries. |
| 12 | **IT Service Management (ITSM)** | Incident, change, problem, service-desk — ITIL 4 aligned. | MTTR, MTTA, Change Success Rate, First Contact Resolution, SLA Attainment | ITIL 4 | **NEW** — recurring ask in IT-org Power BI. |
| 13 | **ESG & Sustainability** | Environmental, social, governance metrics aligned to GRI/SASB/TCFD. | Scope 1/2/3 Emissions, Energy Intensity, Diversity Ratio, Board Independence % | [13] | **NEW** — non-optional for 2026 enterprise rollouts. |
| 14 | **Education & Student Outcomes** | Enrolment, persistence, attainment, equity gaps. | Enrolment Yield, Persistence Rate, Graduation Rate, Equity Gap | EDUCAUSE / NCES | Rename "Education Analytics". |
| 15 | **Public Sector & Government Services** | Citizen-service performance, program outcomes, public-finance reporting. | Service Wait Time, Program Take-Up Rate, Cost per Citizen Served, Audit Compliance | [10] | Rename "Public Sector Programs" — matches OECD/APQC. |
| 16 | **Strategic Analysis (SWOT / BCG / Pareto)** | Cross-domain strategic frames over bound metrics. | Star/Cash-Cow/Question-Mark mix, 80/20 concentration, SWOT counts | own (lines 176/188/212) | **ADD to dropdown** — silently injected today by preset picker. |
| 17 | **Financial Analysis (Variance / Bridge)** | Decompose period-over-period change into volume/mix/margin/FX. | Volume Variance, Price Variance, Mix Variance, FX Effect, Profit Bridge $ | [8] + own (line 223) | **ADD to dropdown** — silently injected today. Distinct from #4 and #5. |
| 18 | **Quality, Risk & Anomaly Detection** | Statistical outliers, defect rates, control-chart monitoring. | Defect Rate, Z-score Outliers, Control-Chart Breaches, FPY %, Cpk | Six Sigma / SPC + own (line 235) | **ADD to dropdown** — silently injected today. |

Notes on disagreement and contested terms:

- **"HR Analytics" vs "People Analytics"**: Bersin's research and most post-2020 vendor literature have moved to "People Analytics"; "HR Analytics" still appears in older Tableau/Power BI templates [4][11]. Recommendation: ship "People & Workforce Analytics" as primary label and keep "HR Analytics" as a recognised alias for backward-compat.
- **"Customer Success" vs "Customer Experience"**: SaaS-heavy taxonomies prefer "Customer Success & Retention" (post-sale lifecycle). "Customer Experience" is a broader umbrella that also covers pre-sale and survey instrumentation. Keep them separate; we currently only need #3.
- **Gartner's Analytics Maturity Model is *not* a domain taxonomy** — it's a capability model (Descriptive/Diagnostic/Predictive/Prescriptive across People/Process/Technology) [1][2]. It is useful as a *positioning* framework, not as a domain list. Earlier internal references that cited Gartner for the domain list are technically mis-attributed.
- **IBCS** governs notation and visual grammar (the SUCCESS rules) [8]. It does not prescribe domain categories. Keep it cited only where it informs *variance reporting* conventions (#17), not the dropdown structure.

##### Gaps to add (ranked by likelihood of executive demand)

1. **FP&A — Planning & Forecasting** (#5). Highest demand — present in every BI vendor's template gallery and a top hit in finance leadership surveys [6].
2. **ESG & Sustainability** (#13). Becoming non-optional under CSRD/SEC climate-disclosure rules; OECD review of ESG metrics confirms it has crystallised into a standalone domain [13].
3. **Risk, Audit & Compliance** (#11). Asked for by every regulated industry (banking, insurance, healthcare).
4. **IT Service Management (ITSM)** (#12). Universal inside IT departments; aligns to ITIL 4.
5. **Manufacturing & OEE** (#7, rename existing). Manufacturing customers expect to see "OEE" in the label, not just "Quality" [7].
6. **Marketing Funnel & Demand Gen** (#2, rename existing). "Marketing Analytics" is too vague; the funnel metaphor anchors vocabulary much better.

##### Implementation note

Editing target is **single-file, addition-only** to preserve backward compatibility of every author's saved `insightsDomain` string. No deletions; existing labels become recognised aliases.

1. **`genieChatVisual/src/setupStep5.tsx:46-59`** — replace `DOMAIN_PRESETS` with the 18-row canonical list. Order matters (it's the dropdown order); recommend grouping by function (Commercial → Finance → Operations → People → Public-good → Cross-cutting frames).
2. **`genieChatVisual/src/setupStep5.tsx:155-160`** — update the hint/example text on the `insightsDomain` FieldMeta entry to cite the new flagship examples (Sales Performance · FP&A · Healthcare Operations · ESG & Sustainability).
3. **`genieChatVisual/src/insightsPresetLibrary.ts`** — add `domain:` strings on the existing SWOT/BCG/Pareto/Variance/Anomaly presets that match the new canonical labels (Strategic Analysis, Financial Analysis, Quality Risk & Anomaly Detection). No new presets required for the launch — the dropdown can list the label even when no bundled custom-section preset exists today (matches current behaviour for Marketing/Operations/Manufacturing/Education/Public Sector).
4. **Optional alias map** (small new export in `setupStep5.tsx`) so the `DomainPicker` mode-detection at `setupStep5.tsx:962` resolves "HR Analytics" → "People & Workforce Analytics" etc. without user-visible flicker for existing reports.
5. **Tests**: extend the existing Section A / Section C unit tests in `genieChatVisual/tests/` to assert the dropdown contains the 18 canonical labels and that aliasing resolves the legacy 12 strings.

No changes required in `settings.ts`, `visualHelpers.ts`, `insightsCache.ts`, or `capabilities.json` — `insightsDomain` is already a free-text field and the cache key is on the verbatim string (Wave 27 tripwire respected).

##### References

1. [Gartner's Analytics Maturity Model | Digital.ai](https://digital.ai/catalyst-blog/it-decision-making-through-the-lens-of-gartners-analytics-maturity-model/)
2. [The Gartner Data and Analytics Maturity Assessment for CDAOs](https://www.gartner.com/en/data-analytics/research/data-analytics-maturity-score)
3. [Tableau Dashboard Templates Workbook (Plattner)](https://www.tableau.com/blog/jeff-plattner-start-saving-time-tableau-dashboard-templates-workbook)
4. [32 Best Power BI Dashboard Examples & Templates 2026 — Coupler.io](https://blog.coupler.io/power-bi-dashboard-examples/)
5. [Industry Solutions in Microsoft Fabric — Microsoft Learn](https://learn.microsoft.com/en-us/industry/industry-data-solutions-fabric)
6. [KPIs in FP&A: Measuring What Matters Most — Corporate Finance Institute](https://corporatefinanceinstitute.com/resources/fpa/kpis-in-fpa-measuring-what-matters-most/) and [10 Key Metrics & KPIs Every FP&A Professional Should Track — Apliqo](https://www.apliqo.com/resources/blog/10-key-metrics-and-kpis-every-fp-a-professional-should-track)
7. [What Is OEE? — OEE.com](https://www.oee.com/) and [Overall Equipment Effectiveness — Lean Production](https://www.leanproduction.com/oee/)
8. [International Business Communication Standards — IBCS Association](https://www.ibcs.com/) and [IBCS — Wikipedia](https://en.wikipedia.org/wiki/International_Business_Communication_Standards)
9. [ThoughtSpot Adds Analytics App Templates — TechTarget](https://www.techtarget.com/searchbusinessanalytics/news/252517952/ThoughtSpot-adds-analytics-app-templates-more-automation)
10. [APQC Process Classification Framework (PCF) — Cross-Industry](https://www.apqc.org/resource-library/resource-collection/apqcs-process-classification-framework-pcf-cross-industry-and)
11. [Definitive Guide to People Analytics — Josh Bersin](https://joshbersin.com/definitive-guide-to-people-analytics/) and [Systemic People Analytics — Josh Bersin](https://joshbersin.com/systemic-people-analytics/)
12. [Clinical & Business Intelligence — HIMSS Analytics](https://www.himssanalytics.org/himss-taxonomy-topics/clinical-business-intelligence) and [25 Best Healthcare KPIs — insightsoftware](https://insightsoftware.com/blog/25-best-healthcare-kpis-and-metric-examples/)
13. [Behind ESG Ratings — OECD (2025)](https://www.oecd.org/content/dam/oecd/en/publications/reports/2025/02/behind-esg-ratings_4591b8bb/3f055f0c-en.pdf) and [ESG Metrics — TechTarget](https://www.techtarget.com/sustainability/feature/ESG-metrics-Tips-and-examples-for-measuring-ESG-performance)
14. [What Matters: How to Scale Advanced Analytics in Corporate Functions — McKinsey](https://www.mckinsey.com/capabilities/operations/our-insights/what-matters-how-to-scale-advanced-analytics-in-corporate-functions)



---

# Part 4 — AI Insights Section Archetype Taxonomy

*(Source: `INSIGHTS_SECTION_TAXONOMY.md`)*

##### AI Insights — Section Archetype Taxonomy

> Research-backed catalog for the "Custom AI Insights Sections" preset library bundled in `genieChatVisual/src/insightsPresetLibrary.ts`. Establishes the canonical archetype library, surfaces hard-coded values that should become parameters, and gives a keep / rename / restructure recommendation for every shipped preset.

---

##### Executive summary

- **Two answer-first frameworks (Minto Pyramid + BLUF) should govern every preset.** Each section must lead with the headline number / verdict; supporting data follows. Today's presets already do this for tables, but the SWOT and Variance presets bury the punchline.
- **One hardcoded threshold leaks into the prose: SWOT THREATS uses `>$5,000` profit drop ([insightsPresetLibrary.ts:181](../genieChatVisual/src/insightsPresetLibrary.ts#L181)).** This is currency-specific, scale-specific, and demo-data-specific. It belongs in a `params.materialityUsd` knob, not in the prompt body. No other `$` literals exist in the preset prose; the `change $` tokens at lines 226 and 237 are formatter directives, not thresholds.
- **The bundled library covers 17 presets but is missing five canonical archetypes that modern executive reporting standards consider table-stakes**: BLUF Headline, Pyramid Recommendation, OKR Scorecard, North Star Metric tracker, and AARRR Pirate-Metrics funnel. Recommend adding these (addition-only) and parameterizing SWOT.

---

##### Part 1 — Current preset inventory

Source: [genieChatVisual/src/insightsPresetLibrary.ts](../genieChatVisual/src/insightsPresetLibrary.ts) (consumed by [setupStep5.tsx:34](../genieChatVisual/src/setupStep5.tsx#L34)).

##### Metric direction presets (3)
| ID | Label | Domain | File:Line | Hardcoded values |
|---|---|---|---|---|
| `retail-sales` | Retail / sales | Retail Performance | L19–24 | All thresholds inlined as prose (e.g. `>=8% growth`, `<=4% return`). Not currency-coupled but locale-coupled. |
| `operations-supply-chain` | Operations / supply chain | Supply Chain Operations | L26–31 | `<=2 days`, `<=1.5 kg CO2/order` etc. — unit-coupled. |
| `healthcare-hospital-ops` | Healthcare / hospital ops | Hospital Operations | L33–38 | Clinical thresholds (`<=4.5 days LOS`, `<=10% readmit`). |

##### Custom section presets (14)
| ID | Label | Sections (## HEADERs) | Structure | Hardcoded values flagged |
|---|---|---|---|---|
| `sales-performance` | Sales performance | SEGMENT MOVEMENT, REGION HOTSPOTS, PRODUCT MIX, NEXT ACTIONS | pipe table x3 + numbered list | None |
| `customer-health` | Customer health | CHURN SIGNALS, NPS DRIVERS, SEGMENT GROWTH, SAVE PLAYS | table + bullets x2 + numbered | None |
| `operations-supply-chain` | Operations supply chain | SERVICE GAPS, SUPPLIER RISK, STOCK PRESSURE, OPS ACTIONS | table x2 + bullets + numbered | None |
| `hospital-operations` | Hospital operations | BED PRESSURE, READMISSION COHORTS, FLOW BOTTLENECKS, CARE OPS ACTIONS | table x2 + bullets + numbered | None |
| `hr-workforce` | HR workforce | ATTRITION HOTSPOTS, **HIRING FUNNEL**, PERFORMANCE MIX, WORKFORCE ACTIONS | table x2 + bullets + numbered | None — but "HIRING FUNNEL" is the only funnel section in the library. |
| `finance-budget` | Finance budget | VARIANCE DRIVERS, EXPENSE HOTSPOTS, CASH POSITION, FINANCE ACTIONS | table + bullets + prose + numbered | "materiality threshold" referenced but not defined (L108) — should be a param |
| `superstore-executive-brief` | Superstore executive brief | EXECUTIVE READOUT, DECISION FOCUS | bullets + numbered | Hardcoded segments (`Furniture, Office Supplies, Technology`) — demo-data-coupled |
| `superstore-operational-drilldown` | Superstore operational drilldown | REGION MARGIN MAP, SEGMENT PRESSURE, SHIP MODE SIGNALS, STATE OUTLIERS, FIELD ACTIONS | tables + bullets + numbered | Hardcoded `Central, East, South, West` and `Consumer, Corporate, Home Office` |
| `superstore-merchandising-focus` | Superstore merchandising focus | CATEGORY MIX, SUBCATEGORY RANKING, LOSS MAKERS, MERCH ACTIONS | tables + bullets + numbered | Same demo-coupling |
| `superstore-growth-opportunities` | Superstore growth opportunities | SEGMENT GROWTH, GEOGRAPHIC UPSIDE, ATTACH PLAYS | table + bullets + numbered | Same demo-coupling |
| `superstore-risk-and-compliance` | Superstore risk and compliance | RETURN EXPOSURE, DISCOUNT ABUSE, MARGIN EROSION, CONTROL ACTIONS | tables + bullets + numbered | Same demo-coupling |
| `swot-analysis` | SWOT analysis | STRENGTHS, WEAKNESSES, OPPORTUNITIES, THREATS | bullets x4 with thresholds | **`margin > 15%`, `margin < 5%`, `growth > 20%`, `margin < 10%`, and the offending `>$5,000` profit-drop threshold at L181** |
| `bcg-matrix` | BCG growth-share matrix | STARS, CASH-COWS, QUESTION-MARKS, DOGS | bullets x4 (median split) | `margin > 15%` (L193) — strategy-rule, not currency |
| `rfm-segmentation` | RFM customer segmentation | CHAMPIONS, AT-RISK, HIBERNATING, PROMISING | bullets x4 (quintile-based) | Quintile cuts inline — could be `params.quantiles` |
| `pareto-8020` | Pareto 80/20 analysis | CUSTOMER PARETO, PRODUCT PARETO, REVENUE AT RISK | bullets + bend-point analysis | `>20% revenue drop` (L216) — should be `params.atRiskThresholdPct` |
| `variance-bridge` | Variance / waterfall analysis | PROFIT BRIDGE, REGIONAL CONTRIBUTION, REVENUE VARIANCE, ATTRIBUTION ACTIONS | bullets + waterfall + numbered | None hardcoded; formula-driven |
| `anomaly-detection` | Anomaly / outlier detection | MONTHLY ANOMALIES, MARGIN ANOMALIES, DISCOUNT ANOMALIES, CONTROL RECOMMENDATIONS | bullets x3 + numbered | `z > 2` (L237, L238), `z > 1.5` (L239) — should be `params.zScoreThreshold` |

**Important finding**: there is **no "Marketing Funnel" preset**. The user's mental model conflated the `HIRING FUNNEL` section inside `hr-workforce` with a marketing funnel preset. The library has zero AARRR / Pirate-Metrics / marketing-funnel coverage today.

---

##### Part 2 — Recommended canonical archetype library

Each row = one section archetype. Pick-and-mix into presets. Authors cited inline; numbered references at the foot.

| # | Archetype | Answers | Origin / framework | Typical structure | When to use | Suggested parameters |
|---|---|---|---|---|---|---|
| 1 | **BLUF Headline** | "What is the verdict in one sentence?" | U.S. military comms, formalized in field manuals; popularized in business by Animalz, Persimmon Group [1][2] | Single bold sentence + one supporting number | Top of every report; replaces "Executive readout" intro | `tone`, `maxWords` |
| 2 | **Pyramid Recommendation** | "What is the answer, supported by 3 reasons?" | Barbara Minto, *The Minto Pyramid Principle* (1987), McKinsey [3] | Bold answer → 3 sub-points → evidence under each | Replacement for unstructured "executive summary" | `numSupportingReasons` (default 3) |
| 3 | **SCQA Brief** | "Situation, complication, question, answer" | Minto, applied to introductions [3][4] | 4 short paragraphs in S-C-Q-A order | Briefing notes, decision memos | `complicationFraming` (risk vs opportunity) |
| 4 | **SWOT (Quantified)** | "Where are we strong/weak/exposed?" | SRI, Albert Humphrey, TAPP project 1960–70 (originally SOFT, renamed at Zurich 1964) [5][6] | 4 bullet groups | Annual planning, board prep | `materialityCurrency`, `materialityValue`, `growthThresholdPct`, `marginThresholdPct`, `timeHorizon` |
| 5 | **BCG Growth-Share** | "Which units to invest, milk, fix, kill?" | Bruce Henderson, BCG, *Perspectives* "The Product Portfolio" 1970 [7] | 2x2 quadrant w/ median splits | Portfolio review, capital allocation | `splitMethod` (median/mean/manual), `divestMarginFloorPct` |
| 6 | **Eisenhower / Urgent-Important** | "What to do, schedule, delegate, drop?" | Dwight D. Eisenhower 1954 speech; popularized as a 2x2 by Stephen Covey, *7 Habits* (1989) [8] | 2x2 quadrant | Action prioritization at end of report | `urgencyHorizonDays` |
| 7 | **RICE Score** | "Which initiatives win the prioritization race?" | Sean McBride, Intercom, 2016 [9] | Scored table: Reach × Impact × Confidence ÷ Effort | Backlog triage, roadmap | `reachWindow` (mo/qtr), `effortUnit` (person-weeks) |
| 8 | **OKR Scorecard** | "Are we on track against objectives?" | Andy Grove, Intel (1970s); coined "OKR" by John Doerr; Doerr's *Measure What Matters* (2018) [10] | Objective + 3-5 KRs with 0.0-1.0 score | Quarterly business review | `scoreThreshold`, `cadence` |
| 9 | **North Star Metric Tracker** | "Is our one number moving?" | Sean Ellis (coined "growth hacking"), formalized as framework by John Cutler @ Amplitude [11] | Single metric + 3-5 input metrics | Growth-team weekly | `metricDefinition`, `targetTrajectory` |
| 10 | **AARRR / Pirate Metrics** | "Where in the funnel are users leaking?" | Dave McClure, 500 Startups, Ignite Seattle 2007 [12] | Funnel: Acquisition → Activation → Retention → Referral → Revenue | Marketing/product growth review | `cohortWindowDays`, `revenueDefinition` |
| 11 | **RFM Segmentation** | "Which customers to retain, win-back, prune?" | Roots in 1930s direct mail; formalized by Arthur Hughes, *Strategic Database Marketing* (1994) [13] | Quintile-cut tables: Champions / At-risk / Hibernating / Promising | CRM and lifecycle marketing | `quantileCount` (default 5), `recencyWindowDays` |
| 12 | **Pareto 80/20** | "Which few drive the many?" | Vilfredo Pareto (1896 income study); applied to QC by Joseph Juran (1941) [14] | Sorted bar + cumulative line + bend-point callout | Concentration risk, top-N analysis | `concentrationTargetPct` (default 80), `atRiskThresholdPct` |
| 13 | **Variance Bridge / Waterfall** | "What drove the change vs prior?" | FP&A standard; PVM decomposition documented by FTI Consulting, Zebra BI, FP&A Trends [15] | Waterfall: prior → volume → price → mix → new → discontinued → current | Monthly close, plan vs actual | `comparisonPeriod`, `decompositionLevel` (Cat/SubCat) |
| 14 | **Anomaly Z-Score** | "What is statistically unusual this period?" | Statistical process control (Shewhart, Western Electric rules 1956); modernized as monitoring/alerting | Table: metric, baseline μ, current, σ, z-score, flag | Quality / risk surveillance | `zScoreThreshold` (default 2.0), `baselineWindow` |
| 15 | **Cohort Retention Grid** | "Are newer cohorts retaining better?" | DAU/MAU and cohort analysis literature; Eric Ries *Lean Startup* (2011); Amplitude Behavioral Cohorts | Triangular heatmap: cohort × period | SaaS retention, lifecycle | `cohortGranularity` (week/mo), `lookbackPeriods` |
| 16 | **MoSCoW Prioritization** | "Must / Should / Could / Won't have?" | Dai Clegg, Oracle UK (DSDM Atern, 1994) | 4 buckets, must-have callouts | Scoping, release planning | None (categorical) |
| 17 | **NPS Driver Decomposition** | "What's lifting / dragging promoter score?" | Fred Reichheld, *The Ultimate Question* (2006), Bain | 2 bullet groups (lift / drag) + driver list | Quarterly CX review | `npsBands` (default −100..+100) |
| 18 | **Risk Heatmap** | "Where do likelihood × impact concentrate?" | COSO ERM (2004), ISO 31000 (2009) | 5x5 likelihood × impact matrix | Compliance, ops risk review | `bandsLikelihood`, `bandsImpact` |
| 19 | **OKR-style Decision Focus** | "Top 3 decisions this period?" | Hybrid of Pyramid Principle + OKR cadence [3][10] | Numbered list (3) with owner + financial outcome | Closing slide of any executive deck | `numDecisions` (default 3), `requireOwner` (bool) |
| 20 | **IBCS Notation Summary** | "Single chart-grade comparison row" | Rolf Hichert, IBCS Association; SUCCESS rules [16] | One IBCS-styled comparison block (AC/PY/PL/FC) | Standardized monthly KPI rows | `comparisonScenarios`, `varianceFormat` (abs/pct) |
| 21 | **Loss-Maker Drilldown** (existing) | "Which items destroy profit?" | Common merchandising practice; close kin to BCG Dogs | Bullets + bold for negative-profit items | Retail merch review | `lossThresholdPct` |
| 22 | **Geographic Heatmap Summary** | "Where does the map concentrate?" | Stephen Few, *Information Dashboard Design* (2006) — at-a-glance principle [17] | Region-ranked table or heatmap | Region/territory review | `regionField`, `topN` |

---

##### Part 3 — Recommendation per existing preset

| Preset id | Action | Rationale |
|---|---|---|
| `retail-sales` (metric direction) | **Keep** | Threshold rules are appropriate as a vocabulary; not currency-coupled. |
| `operations-supply-chain` (metric) | **Keep** | Same. |
| `healthcare-hospital-ops` (metric) | **Keep** | Same. |
| `sales-performance` | **Keep** | Clean structure, no hardcoding. Aligns with archetype #1 + #19. |
| `customer-health` | **Keep**; consider adding NPS Driver Decomposition (#17) as 5th section | Currently bullets NPS — promote to a structured driver decomposition. |
| `operations-supply-chain` (custom) | **Keep** | No hardcoded values; structure is sound. |
| `hospital-operations` | **Keep** | Same. |
| `hr-workforce` | **Keep**; **rename "HIRING FUNNEL" → "RECRUITING FUNNEL"** | Avoid colliding with future AARRR marketing funnel preset. |
| `finance-budget` | **Restructure**: hoist `materialityThreshold` into preset-level `params` and reference as `{{materialityThreshold}}` in the prompt | Currently the prompt says "above the materiality threshold" without ever defining it. |
| `superstore-*` (5 presets) | **Keep as demo, rename to `demo-superstore-*`** | These are dataset-specific. Marking them clearly as demo prevents users from selecting them on non-Superstore data. |
| `swot-analysis` | **Restructure — parameterize** | Hardcoded `>$5,000` (L181) MUST become a `params.materiality: { currency, value }` knob. Also lift `15%`, `5%`, `20%`, `10%` to `params.thresholds.{strongMargin, weakMargin, growthFloor, opportunityMarginCeiling}`. The preset should ship with sane defaults but render `{{materialityFmt}}` into the prompt at use-time. |
| `bcg-matrix` | **Keep**; consider param for `divestMarginFloorPct` (currently `>15%`) | Strategy rule, low priority. |
| `rfm-segmentation` | **Keep**; consider `params.quantileCount` | Quintile is industry standard but quartile is also common. |
| `pareto-8020` | **Restructure**: lift `>20% revenue drop` (L216) into `params.atRiskThresholdPct` | Same currency-of-thinking issue as SWOT. |
| `variance-bridge` | **Keep** | Formula-driven, no hardcoding. Best-in-class structure. |
| `anomaly-detection` | **Restructure**: `z > 2` and `z > 1.5` → `params.zScoreThreshold` | Two of three sections use the same constant; centralize. |

##### New presets to add (addition-only)
1. `bluf-headline` — wraps archetype #1 (single section).
2. `pyramid-recommendation` — wraps archetype #2 + #3.
3. `okr-scorecard` — wraps archetype #8.
4. `north-star` — wraps archetype #9.
5. `aarrr-pirate-metrics` — wraps archetype #10. (This is the missing "marketing funnel" the user expected.)

---

##### Part 4 — Implementation note

All changes are **addition-only** in two files plus a new optional types extension:

1. **[genieChatVisual/src/insightsPresetLibrary.ts](../genieChatVisual/src/insightsPresetLibrary.ts)**
   - Extend `CustomSectionPreset` with optional `params?: Record<string, ParamSpec>` and `defaults?: Record<string, unknown>`. Existing presets with no `params` continue to work unchanged.
   - Add `{{materialityFmt}}`, `{{strongMarginPct}}`, etc. token interpolation for the SWOT, Pareto, and anomaly presets.
   - Append the 5 new presets at the end of `CUSTOM_SECTION_PRESETS`.
2. **[genieChatVisual/src/setupStep5.tsx](../genieChatVisual/src/setupStep5.tsx)** (consumer at L1039, L1062)
   - When a selected preset has `params`, render a small param panel below the preset card (use existing format-pane primitives).
   - Token-interpolate before injecting the section text into `instruction`.
3. **[genieChatVisual/src/visualHelpers.ts](../genieChatVisual/src/visualHelpers.ts)** (`buildInsightsStagePrompts`)
   - No structural change required. Just pass interpolated text through.

Per the Wave 22 sanitization tripwire ([genieChatVisual/tests/security.test.ts](../genieChatVisual/tests/security.test.ts)), any new `{{token}}` interpolation MUST flow through the existing sanitizer pipeline before reaching the Genie prompt. Do not bypass it.

Per the Wave 27 cache-key tripwire, do NOT change preset `id`s in place — the Superstore renames above must use **new** ids (e.g., `demo-superstore-executive-brief`) and leave the old ids as deprecated aliases for at least one release, otherwise every cached Insights run on disk is invalidated with no migration.

---

##### References

1. Wikipedia — *BLUF (communication)*. <https://en.wikipedia.org/wiki/BLUF_(communication)>
2. Animalz — *BLUF: The Military Standard That Can Make Your Writing More Powerful*. <https://www.animalz.co/blog/bottom-line-up-front>
3. Minto, Barbara. *The Pyramid Principle: Logic in Writing and Thinking* (1st ed. 1987). Overview: <https://modelthinkers.com/mental-model/minto-pyramid-scqa>; think-cell summary: <https://www.think-cell.com/en/resources/content-hub/using-the-pyramid-principle-to-build-better-powerpoint-presentations>
4. ManagementConsulted — *SCQA Framework*. <https://managementconsulted.com/scqa-framework/>
5. Humphrey, Albert S. — *SWOT Analysis for Management Consulting*, SRI Alumni Newsletter (2005). Mirror: <https://universe.bits-pilani.ac.in/uploads/SWOT%20Analysis.pdf>
6. Wikipedia — *Albert S. Humphrey*. <https://en.wikipedia.org/wiki/Albert_S._Humphrey>
7. Henderson, Bruce D. — *The Product Portfolio*, BCG Perspectives (1970). BCG retrospective: <https://www.bcg.com/about/overview/our-history/growth-share-matrix>; Wikipedia: <https://en.wikipedia.org/wiki/Growth%E2%80%93share_matrix>
8. Covey, Stephen. *The 7 Habits of Highly Effective People* (1989); see also Eisenhower's 1954 Northwestern speech. Background: <https://www.todoist.com/productivity-methods/eisenhower-matrix>; <https://en.wikipedia.org/wiki/First_Things_First_(book)>
9. McBride, Sean — *RICE: Simple prioritization for product managers*, Intercom blog (2016). <https://www.intercom.com/blog/rice-simple-prioritization-for-product-managers/>
10. Doerr, John — *Measure What Matters* (Penguin, 2018); Grove, Andy — *High Output Management* (1983). History: <https://www.whatmatters.com/articles/the-origin-story>
11. Ellis, Sean — *Finding the Right North Star Metric*, GrowthHackers (2017). <https://medium.com/growthhackers/finding-your-north-star-metric-fc1c1f71cbcb>
12. McClure, Dave — *Startup Metrics for Pirates*, Ignite Seattle (2007). Slides: <https://www.slideshare.net/slideshow/startup-metrics-for-pirates-long-version/89026>; Inc. retrospective: <https://www.inc.com/walter-chen/aarrr-dave-mcclure-s-pirate-metrics-and-the-only-five-numbers-that-matter.html>
13. Hughes, Arthur M. — *Strategic Database Marketing* (1994). Wikipedia overview: <https://en.wikipedia.org/wiki/RFM_(market_research)>
14. Juran, Joseph M. — *Quality Control Handbook* (1951), naming the Pareto Principle after Vilfredo Pareto's 1896 *Cours d'économie politique*. Wikipedia: <https://en.wikipedia.org/wiki/Pareto_principle>; Juran Institute: <https://www.juran.com/blog/a-guide-to-the-pareto-principle-80-20-rule-pareto-analysis/>
15. FTI Consulting — *A Quantifiable Approach To Price Volume Mix Analysis*. <https://www.fticonsulting.com/insights/white-papers/quantifiable-approach-price-volume-mix-analysis>; CFO Secrets — *Art and Science of Variance Analysis*. <https://www.cfosecrets.io/p/art-and-science-of-variance-analysis>
16. Hichert, Rolf & Faisst, Jürgen — *International Business Communication Standards (IBCS) v1.2* (IBCS Association). <https://www.ibcs.com/ibcs-standards-1-2/>; Wikipedia: <https://en.wikipedia.org/wiki/International_Business_Communication_Standards>
17. Few, Stephen — *Information Dashboard Design: Displaying Data for At-a-Glance Monitoring* (Analytics Press, 2nd ed. 2013). <https://www.amazon.com/Information-Dashboard-Design-At-Glance/dp/1938377001>



---

# Part 5 — UX Re-sequencing Audit

*(Source: `UX_RESEQUENCING_AUDIT.md`)*

##### UX Re-sequencing Audit — AI Insights / Chat / Setup

> Compiled from beast-mode investigation, May 2026. Identifies feature ordering changes that would meaningfully improve a first-time user's experience.
>
> **Naming note:** the AI Insights authoring cluster (Authoring Mode + Analytics Domain + Custom AI Insights Sections JSON) lives in **Section A** of the Setup tab (`setupStep5.tsx:2547-2754`). Section B is the separate Knowledge Base toggles (chart/stat/reporting rules). Earlier drafts conflated the two — corrected here and in PEPPULSE_NARRATIVE_AUDIT.md and WAVE_32_SPEC.md.

---

##### 1. AI Insights tab — stage order

Current order is wired in [visualHelpers.ts:751-812](../genieChatVisual/src/visualHelpers.ts) (HEADLINE+KPI → TRENDS → DRIVERS/RISKS → RECOMMENDED ACTIONS), with an explicit prompt-chain rationale ("WHAT → WHY → SO WHAT") at line 719-723.

| # | Suggestion | Severity | Effort | Risk |
|---|---|---|---|---|
| 1.1 | Keep RECOMMENDED ACTIONS at the bottom. The "WHAT → WHY → SO WHAT" arc is intentional and aligns with the BLUF/inverted-pyramid pattern — but ALSO add a "Jump to Actions" anchor pill in the HEADLINE card. Executives skim HEADLINE then jump; they don't want ACTIONS hijacking the second card before they've seen the trend. | MEDIUM | small | additive |
| 1.2 | Do NOT swap OPPORTUNITIES and ACTIONS. RISKS/OPPORTUNITIES MUST come before ACTIONS — the prompt explicitly enforces "do not restate risks" (line 807). Swapping breaks the prompt chain. | — | — | (don't do) |
| 1.3 | KPI SNAPSHOT collapsible-after-first-view: YES, but persist per-section state in localStorage (reuse the Wave 27 cache key prefix). Default expanded on first load; collapsed thereafter. | HIGH | small | additive |
| 1.4 | View toggle order is data-driven, not curated — see [visualHelpers.ts:1606-1624](../genieChatVisual/src/visualHelpers.ts). Push order is `narrative → chart → table → sql → trace`. That IS frequency-of-use ordered (analyst flow), but `chart` should precede `table` (it does) and `narrative` is correctly first. No change needed. Re-order for the analyst role only if `roleMode==="analyst"` (sql/trace first). | LOW | small | behaviour-changing |

---

##### 2. Chat tab — layout

Current top-to-bottom in [visual.tsx:3340-3445](../genieChatVisual/src/visual.tsx): messages → suggestions ("Try asking") → filters → sync-bar → compose. Note: suggestions render BELOW the conversation, not above as commonly assumed.

| # | Suggestion | Severity | Effort | Risk |
|---|---|---|---|---|
| 2.1 | Collapse suggestions + filters into a single "Refine" accordion above compose. Two adjacent chip-rows (lines 3363, 3417) compete for attention and squeeze the conversation. One accordion, default collapsed once `messages.length > 2`. | HIGH | medium | additive |
| 2.2 | Area/intent picker (Performance/Issue/Risk/Opportunity at line 4484) is BURIED inside `WelcomeSection` and disappears the moment the first message arrives. Promote to a persistent compact pill row pinned above compose, OR surface as a slash-menu in the compose bar. | HIGH | medium | behaviour-changing |
| 2.3 | Per-message action ordering: today's order is view-toggle row first, then feedback. The most-likely first action after reading a reply is "is this right?" (👍/👎) or "show me the data" (Table/Chart). Recommended order: **Chart · Table · Copy · 👍 · 👎 · Regenerate · SQL · Trace** — surface high-frequency primary actions left, governance/dev to the right. | MEDIUM | small | behaviour-changing |
| 2.4 | Cycling placeholder hint in compose: YES — rotate every 6s through 3-4 examples derived from the same `latestActions` array already in scope. Use `aria-live="off"` to avoid SR spam. Pause on focus. | MEDIUM | small | additive |
| 2.5 | Space tabs (multi-space) are correctly above messages — keep. But sync-bar (line 3445) sits BELOW the messages and is easy to miss; move next to the space tabs. | LOW | small | behaviour-changing |

---

##### 3. Setup tab — section ordering

Current: 0 → A → B → C → H → D → E → F → G ([setupStep5.tsx:2382, 2523, 2982, 3103, 3206, 3369, 3581, 3733, 3881](../genieChatVisual/src/setupStep5.tsx)).

| # | Suggestion | Severity | Effort | Risk |
|---|---|---|---|---|
| 3.1 | Merge Section A (Profile + Identity) into Section 0. They are one user-flow step ("who am I and what features do I want"), and Section A's domain-label feeds the feature toggles' descriptions. | HIGH | medium | behaviour-changing (settings model unchanged, just rendering) |
| 3.2 | Move Section H (SQL Configuration — CTE preamble, forbidden tables) DOWN after F. The H-after-C "governance grouping" rationale is sound for an admin re-visiting Setup, but a first-time user reaches H expecting "next step" and faces CTE syntax. New optimal order: **0+A → B → C → D → E → F → G → H** (essential → multi-space → orchestration → display → developer → advanced SQL). | HIGH | small | behaviour-changing |
| 3.3 | Add a one-line "Essential / Optional / Advanced" divider strip between sections C and D, and between G and H. Pure visual cue, no settings model change. | MEDIUM | small | additive |
| 3.4 | Section G (Genie space sync) is powerful but only meaningful AFTER C (forbidden columns) and D (multi-space) are configured — current placement at the end is correct. Keep. | — | — | (no change) |

---

##### Top 3 quick wins for the leadership demo

1. **3.2 — move Section H to the bottom** (small effort, removes the biggest "what is this?" moment in Setup).
2. **2.2 — pin the area/intent picker** above compose (kills the biggest discoverability gap in Chat).
3. **1.3 — collapse KPI SNAPSHOT after first view** (lets HEADLINE + TRENDS dominate the executive's first scroll).

All three are low-risk and additive-leaning, deliverable in one session.

---

*Audit by beast-mode investigation agent, May 2026. No code modified — analysis only.*



---

# Part 6 — Wave 32 Implementation Spec

*(Source: `WAVE_32_SPEC.md`)*

##### Wave 32 — Onboarding Wizard + Recipe Library + Whole-Config Test + Authoring Mode UX

> Implementation spec compiled from beast-mode investigation + live UX brainstorm. Estimated total: **7.5 dev-days** + **1 day Authoring Mode redesign** = **8.5 dev-days** (single dev, no parallelism). Add 1 day buffer → plan **9.5 days**.
>
> **Naming note:** the Authoring Mode UX redesign work targets the AI Insights authoring cluster which lives in **Section A** of the Setup tab (Authoring Mode + Analytics Domain + Custom AI Insights Sections JSON). Earlier drafts called this "Section B" — that's the Knowledge Base toggles, a separate concern. All Wave 32 references below use the corrected Section A label.

---

##### Why this wave

The user feedback is direct: the visual has many features but discoverability is weak. A colleague picking it up cold would struggle. Wave 32 closes that gap with three additive shipments — none of them break existing deployments.

---

##### 1. First-Time Wizard

##### Files
- **Create** `genieChatVisual/src/setupWizard.tsx` (~480 LOC)
- **Create** `genieChatVisual/src/setupWizard.test.tsx` (~180 LOC)
- **Modify** `genieChatVisual/src/visual.tsx` (~40 LOC delta around line 1078 `isConfigured` and the tab-render switch near 2671)
- **Modify** `genieChatVisual/style/visual.less` (~80 LOC for card grid + step rail)

##### Component shape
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

##### Gating
Show wizard when `!isConfigured && !settings.wizardDismissed && activeGenieConfig?.spaceId == null`. Render in place of the Setup tab content (same parent container, NOT a modal — Power BI sandbox sizing is unreliable for overlays).

##### Tests (vitest)
- `wizard.gating.test.tsx` (5 cases): zero-config shows; partial-config skips to Setup; dismissed flag respected; multi-space configured skips; theme-only changes don't trigger
- `wizard.state.test.tsx` (8 cases): backend selection; field validation per backend; Validate red→amber→green transitions; Skip path; Done primes example question

##### Risk
Behavior-changing (changes first-paint UX for new visuals). Mitigation: dismiss flag persists in `settings.advanced.wizardDismissed: boolean`.

##### Acceptance
Drop visual on blank canvas → wizard appears in <1s. Pick Proxy Genie → 3 fields → Validate shows two greens → Done → Chat tab active with placeholder *"Try: What were total sales last quarter?"*. Existing configured visuals never see the wizard.

---

##### 2. Recipe Library

##### Files
- **Create** `genieChatVisual/src/recipes/index.ts` (~60 LOC barrel + types)
- **Create** `genieChatVisual/src/recipes/presets.json` (~220 LOC for 6 presets)
- **Create** `genieChatVisual/src/recipes/recipes.test.ts` (~90 LOC)
- **Modify** `genieChatVisual/src/visual.tsx` Setup tab Section 0 (~120 LOC for picker UI + apply handler)

##### Integration
New collapsible row inside existing **Section 0 (Quick Start)**, not a new section. Single `<select>` + "Apply preset" button + "Preview JSON" disclosure. Sits **above** the existing "Reset to defaults" button. Apply path reuses the same `host.persistProperties` write the wizard uses; preset values overlay onto current settings (does NOT clear unrelated keys like Appearance/Header — that's what Reset is for). Show diff preview before commit.

##### Preset shape
```ts
{ id, label, description, requiresFields: string[], settings: DeepPartial<VisualSettings> }
```
6 presets per spec; secrets (token, hostUrl) listed in `requiresFields` are never baked in — UI prompts post-apply.

##### Presets to ship
1. Single Genie + Proxy (dev)
2. Single Genie + Direct (lab)
3. Multi-space sync (3 domains)
4. Supervisor + 4 spaces (executive)
5. Azure OpenAI starter
6. Bedrock starter

##### Tests (vitest)
- `recipes.shape.test.ts`: schema validation; all 6 presets parse; no preset contains a secret-like key
- `recipes.apply.test.ts`: apply preserves Appearance; overlay merges deep; requiresFields surface in UI prompt list

##### Risk
Additive. Reset behavior unchanged.

##### Acceptance
Pick "Multi-space sync (3 domains)" → preview shows 3 space slots populated → Apply → Setup re-renders with 3 space cards visible → token field still empty with red badge → fill token → Validate works.

##### Parameterized presets (added per live UX feedback)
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

##### 3. One-Click "Test my whole config"

##### Files
- **Modify** `genieChatVisual/src/visual.tsx` — extract orchestrator `runFullDiagnostic()` near line 3823 alongside existing checks (~140 LOC); add footer button + results drawer (~80 LOC)
- **Create** `genieChatVisual/src/diagnostic.test.ts` (~70 LOC)

##### Orchestrator
Sequential `Promise` chain (NOT parallel — proxy rate limits): `connectivity` → `testQuestion` → `runInsightsStage('overview')`. Each step records `{ name, status: 'pending'|'pass'|'fail', ms, detail }`. Total budget cap at 30s; per-step soft-cap at 12s with abort. Reuses existing `runConnectivityCheck`, `runTestQuestion`, and the insights pipeline (call `runInsights(['overview'])` directly, bypassing cache via a `force: true` flag — small additive flag on existing function).

##### UI placement
Setup tab footer next to existing "Test connection" / "Test question" buttons (not top bar — keeps progressive disclosure intact). Results render inline as a 3-row checklist with timing chips; failures expose a "Copy diagnostic" button (sanitized — no token, host masked to `***.cloud.databricks.com`).

##### Tests (vitest)
- `diagnostic.orchestration.test.ts` (5 cases): all-pass path; abort on connectivity fail (skip downstream); per-step timeout; result shape; sanitization of detail strings

##### Risk
Additive — new button, no change to existing paths. Insights `force` flag is additive default-false.

##### Acceptance
Click "Test my whole config" → 3 rows animate from spinner → green/red within 30s → timing visible (e.g. *"Connectivity 240ms · Question 1.8s · Insights 4.2s"*) → failure row expandable with redacted detail.

---

##### 4. Authoring Mode mode-aware progressive disclosure

##### Why
Live user feedback (May 2026): the Authoring Mode dropdown is at the top, but every control below stays visible regardless of which mode is active. The "Suggest from data" button (the call-to-action for AI-assisted) ends up at the BOTTOM of a long section list — the author has to scroll past manual JSON editors and section editors to reach it.

##### Files
- **Modify** `genieChatVisual/src/setupStep5.tsx` Section B (~180 LOC for mode-aware visibility logic + reordering)
- **Modify** `genieChatVisual/style/visual.less` (~30 LOC for collapsed-state styling)
- **Create** `genieChatVisual/src/setupStep5_authoring.test.tsx` (~120 LOC for visibility tests per mode)

##### Behavior per mode
**Preset mode** — Show Authoring Mode + Analytics Domain + read-only sections preview. Hide JSON editor, custom sections list, AI-Suggest panel.

**AI-assisted mode** — Show Authoring Mode + ✨ AI-Suggest panel **promoted to position 2** with prominent "Suggest from data" button + last-run status + read-only preview of proposed sections + small "Override AI proposal" link that reveals the manual editor on click. Auto-fire suggestion once on first selection (with opt-out).

**Custom mode** — Show all manual editing controls (current behavior preserved). Collapse AI-Suggest panel to a one-liner: "Want AI to propose sections? Switch to AI-assisted mode."

##### Implementation note
Field-level visibility is data-driven from a `modeVisibility` map keyed by `insightsAuthoringMode`. Switching modes preserves all field values (existing guarantee unchanged); just toggles render flags. Add a hint badge to the mode dropdown labels: `Preset (recommended)` / `AI-assisted (auto-detect)` / `Custom (advanced)`.

##### Tests (vitest)
- `authoring.visibility.test.tsx` (8 cases): each mode shows the right controls; switching modes doesn't lose values; AI-assist auto-fires once on first selection; "Override AI" link reveals manual editor; mode-switch hides without unmounting (preserves draft state).

##### Risk
Behavior-changing (UX flow shifts), but settings model unchanged. Mitigation: add a "show classic Authoring layout" toggle in Section F (developer settings) so authors who prefer the always-visible layout can opt back in.

##### Acceptance
- Open Setup with no config → pick AI-assisted → "Suggest from data" appears as the second control, no scrolling required.
- Pick Preset → only Analytics Domain visible below; JSON editor hidden.
- Switch from AI-assisted → Custom → manual editor appears with previously-typed values intact.

---

##### Total estimate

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

##### Why this is the right next wave

- **Closes the discoverability gap** — Wizard handles the "I don't know where to start" problem; Recipes handle the "I don't want to fill in 20 fields" problem; Whole-Config Test handles the "did I get it right?" problem.
- **Addresses the PepPulse narrative gaps** — Specifically softens the "configuration, not development" claim from "overstated" to "delivered" once Wizard + Recipes ship.
- **Pure addition-only** — No breaking changes to existing deployments. Existing configured visuals never see the wizard.
- **Sets up Wave 31** — A wizard that knows how to write `proxy/config.json` from in-visual settings is one step from Wave 31's "single source of truth" work.

---

*Spec compiled from beast-mode subagent investigation, May 2026.*



---

# Part 7 — Wave 35 Implementation Spec (Custom SQL)

*(Source: `WAVE_35_SPEC.md`)*

##### Wave 35 — Custom SQL Authoring Mode

> Fourth Authoring Mode where each Insights section is a direct SQL query against the bound backend. Deterministic numbers, no AI variance. Stacks with Section H CTE governance. **~7 dev-days.**

---

##### Why this wave

Today all three Authoring Modes (Preset / AI-assisted / Custom JSON) generate **prompts** that an LLM translates to SQL. Output varies in shape and reliability — acceptable for narrative, risky for hard numbers (revenue, headcount, regulatory metrics, financial close).

Custom SQL skips the prompt-engineering layer: author writes the exact SQL per KPI/section, the visual executes it via the connected backend (or warehouse-direct), and renders the result as a card. **100% deterministic. Cacheable for hours instead of 30 minutes.**

This is the highest-value capability we can ship after the Wave 32 onboarding wedge — it directly closes the "AI variance" gap surfaced in [PEPPULSE_NARRATIVE_AUDIT.md](PEPPULSE_NARRATIVE_AUDIT.md) (item #5: "70%→99% accuracy is unmeasured").

---

##### What it unlocks

1. **Deterministic numbers for the metrics that must be exact** — revenue, SLA compliance, audit counts, regulatory ratios.
2. **Faster + cheaper** — one round-trip; no LLM tokens for those sections.
3. **Cacheable for hours** — SQL hash + binding hash → near-permanent cache.
4. **Section H synergy** — author writes `FROM scoped_sales`; Section H CTE preamble auto-injects governance filters.
5. **Mixed-section pattern** — most powerful: hard KPIs via SQL, soft narrative via AI in the same Insights output.

---

##### Architecture

##### Section type discriminator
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

##### Execution path
- **Databricks Genie backend** — proxy already has `/sql/statements` endpoint; thread the SQL through with profile auth.
- **Azure OpenAI / Bedrock backends** — require explicit `warehouseConnection` in Setup (separate Databricks SQL Warehouse). Custom SQL mode disabled in Setup if no warehouse configured.
- **Section H CTE** — prepended to every SQL section before execution (existing pattern).

##### Validation gates (pre-save)
- SQL syntax check (light — regex for forbidden keywords + paren balance)
- `EXPLAIN <sql>` dry-run via the backend (catches table-not-found, column-not-found, permission errors)
- Forbidden-tables denylist enforced (Section H pattern)
- DML keyword block (already in `sqlExecutor.js`)

##### Cache strategy
Cache key extends [insightsCache.ts](../genieChatVisual/src/insightsCache.ts) with `sqlHash = djb2(section.sql)` for SQL-kind sections. TTL bumped from 30 min → 4 hours for SQL sections (deterministic — only invalidates on SQL edit, schema change, or manual refresh).

---

##### Files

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

##### Tests

##### vitest (~12 cases)
- `sqlSection.types.test`: kind discriminator preserves serialization round-trip
- `sqlSection.validate.test`: rejects DML, accepts SELECT, catches paren imbalance
- `sqlSection.cache.test`: cache key includes sqlHash; SQL edit invalidates; schema change invalidates
- `sqlSection.render.test`: KPI renders big number with delta arrow; table renders columns; chart picks reasonable type
- `sqlSection.section_h.test`: CTE preamble correctly prepended before SQL execution

##### jest (~5 cases)
- `sqlExecutor.kind_aware.test`: routes SQL sections through statement endpoint; AI sections through Genie message endpoint
- `sqlExecutor.cte_inject.test`: Section H CTE prepended; forbidden-tables denied
- `sqlExecutor.explain.test`: /sql/explain returns validation errors before save
- `sqlExecutor.cache_ttl.test`: SQL section TTL is 4h; AI section TTL is 30min

---

##### Backend support matrix

| Backend | SQL execution path | Notes |
|---|---|---|
| Databricks Genie (Proxy) | Proxy `/sql/statements` with profile PAT/OAuth | Section H CTE auto-prepended |
| Databricks Genie (Direct) | Direct `/api/2.0/sql/statements` with PAT | Same; bypass proxy |
| Databricks AI Gateway | Same as Proxy | Wave 35 ships requiring Gateway end-to-end wiring complete |
| Azure OpenAI | Requires `warehouseConnection` (separate SQL warehouse) | SQL execution decoupled from chat backend |
| AWS Bedrock | Requires `warehouseConnection` | Same |

---

##### Risk

- **New code surface** — visual now has TWO execution paths (NLP and direct SQL). Mitigation: shared cache + render layer; section-kind discriminator keeps the boundary clean.
- **Identity / RLS** — direct SQL executes under the profile's identity, just like Genie does. Section H `{{role}}` injection still works. No new identity model.
- **Author skill bar** — authors must write SQL. Mitigation: ship a starter library of SQL templates per common KPI shape (revenue / headcount / SLA / NPS). Document in REPORT_AUTHOR_GUIDE.

---

##### Effort breakdown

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

##### Why this matters for the PepPulse pitch

This single capability flips one of the audit's biggest demo risks (`70%→99% accuracy is unmeasured`) into a strength: *"For the metrics that must be exact, authors write SQL directly — no AI in the loop. AI handles the narrative around the deterministic numbers."* That's a credible, measurable claim a sharp executive can verify.

It also makes the **Section H CTE preamble** materially more powerful — a feature we already ship today. A SQL section against a CTE-scoped data universe is governed-by-construction.

---

*Spec compiled from live UX brainstorm + beast-mode architecture review, May 2026.*



---

# Part 8 — Section H · SQL Configuration deep dive

*(Source: `SECTION_H_SQL_CONFIGURATION.md`)*

##### Section H — SQL Configuration

> **Audience:** Report authors / data engineers who need to scope every AI request to a region, role, or pre-filtered dataset.
> **Coverage:** Both AI Insights AND Chat surfaces. Single-space AND multi-space connectors.
> **Last verified:** Live proxy roundtrip on 2026-05-05 returned conversation_id with status SUBMITTED — prefix arrives at Databricks Genie verbatim.

##### What it does (one paragraph)

Section H injects a parameterized SQL preamble into **every** AI request the visual sends to Databricks Genie. The AI is instructed to build all its SQL on top of your supplied CTE (e.g., `WITH scoped AS (SELECT * FROM sales WHERE region = 'APAC')`) instead of querying the base tables directly. Combined with `{{role}}` template substitution, it lets you scope data per-viewer-role without writing real SSO. Unity Catalog still enforces OLS on top — Section H is prompt-layer scoping, not a security replacement.

##### The three fields

##### 1. Base CTE / WITH clause (`sqlCtePreamble`)

A full SQL `WITH` clause the AI must prepend to every query. Cap: **5,000 characters**.

**Template variables substituted at runtime:**
- `{{role}}` → the active viewer role from Section A's role selector (e.g., `APAC`, `Sales`, `viewer`). Sanitised — quotes, semicolons, comment markers, and SQL keywords like `DROP`/`DELETE`/`UPDATE` are stripped before substitution.
- `{{currentDate}}` → today's date as `YYYY-MM-DD`.
- `{{year}}` → 4-digit year.

**Example:**
```sql
WITH scoped AS (
    SELECT *
    FROM main.superstore.fct_orders
    WHERE region = '{{role}}'
      AND order_date >= '{{year}}-01-01'
)
```

When a viewer with role `APAC` opens the report on 2026-05-05, the AI receives:
```sql
WITH scoped AS (
    SELECT *
    FROM main.superstore.fct_orders
    WHERE region = 'APAC'
      AND order_date >= '2026-01-01'
)
```

##### 2. Forbidden Tables / Views (`sqlForbiddenTables`)

Comma-separated table or view names the AI must never reference. Applied **in addition to** Forbidden Columns in Section C. Cap: **2,000 characters total**, **64 chars per entry**.

Strict identifier validation: each entry must match a SQL identifier pattern (bare/dotted/bracketed/quoted/backticked). Multi-word phrases or sentence fragments are dropped at sanitization time — this prevents prompt-injection attempts that try to smuggle directives by impersonating "table names".

**Example:**
```
raw_pii, staging_customers, internal_audit_log, dim_employee_salaries
```

##### 3. Inject Viewer Role into Prompt (`sqlRlsHintEnabled`)

When ON, sends `[Context] Current viewer role: "<role>"` as a context hint to the AI on every request. Pair with `{{role}}` in your CTE or WHERE filter.

The visual cannot read the viewer's actual login identity (PBI sandbox blocks it). The role comes from Section A's role selector or a DAX measure the report author binds (e.g., `USERPRINCIPALNAME()` switch). **This is a trust shortcut**: a malicious report author could mint claims for any role. Adequate for trusted-author enterprise BI, inappropriate for multi-tenant SaaS.

##### Coverage matrix

The Section H prefix is prepended to **every** outbound message via `getScopePrefix()` in `genie.ts:412`. The cache key includes all governance fields so toggling them invalidates stale Insights runs (Wave 27).

| Surface | Section H applies? | How |
|---|---|---|
| **Chat tab** — single Genie space | ✅ Yes | Visual prepends prefix to every `content` field before POSTing to `/assistant/conversations/start`. |
| **Chat tab** — multi-space (2-9 spaces) | ✅ Yes | Same prefix flows to every active GenieClient instance; each space's request carries identical governance. |
| **Chat tab** — Supervisor mode | ✅ Yes | Visual prepends prefix to content; proxy's `runLocalSupervisor` forwards content verbatim to all 4 helper Genie spaces (per `proxy/server.js` doc-comment). |
| **AI Insights** — single space | ✅ Yes | Each pipeline stage (HEADLINE / TRENDS / RISKS / RECOMMENDED ACTIONS / custom) gets the prefix. |
| **AI Insights** — multi-space Compare view | ✅ Yes | Each space's pipeline gets the prefix independently. |
| **AI Insights** — Supervisor mode | ✅ Yes (but slow — see Wave 22 cycle 5d advisory) | Same propagation as Chat supervisor. |
| **CSV export** (⤓ CSV pill) | ✅ Yes (transitive) | Exports the rendered Insights output, which was already produced under governance. |
| **OpenAI / Bedrock backends** in `mode: "analytics"` | ✅ Yes | The orchestrator's SQL extractor sees the prefix in the prompt context. |

**Override semantics:** Section H is **additive** — it doesn't replace any existing prompt content. The visual's full request to Genie looks like:

```
[Governance rules enforced by this report — follow exactly]:
1. [MANDATORY] DO NOT query, reference, or expose the following columns: email, ssn.
2. [MANDATORY] You MUST use the following CTE preamble in every SQL query you write. Build all analysis exclusively on top of this pre-filtered dataset...
   ```sql
   WITH scoped AS (SELECT * FROM sales WHERE region = 'APAC')
   ```
3. [MANDATORY] DO NOT reference or query the following tables/views: raw_pii.
4. [Context] Current viewer role: "APAC". Apply role-appropriate row scoping in every SQL query.

##### ACTIVE FILTERS (MANDATORY SCOPE)
- region: APAC
- category: Furniture, Office Supplies, Technology

[Power BI Context]
- Bound measures: Total Sales, Total Profit, Profit Margin

[Business Guidance]
You are the Sales Performance assistant for Sample Superstore...

What were total sales by region in 2017?
```

The user's question is at the **bottom**. The governance block is at the top so the model weighs it most heavily.

##### Worked examples

##### Example 1: Region-scoped CTE for a multi-region report

**Use case:** One Power BI report deployed to 4 regional teams (APAC / EMEA / Americas / Global). Each region should only see their own data without maintaining 4 separate reports.

**Section A → Role selector:** Bind a DAX measure `User Role` that returns the viewer's region:
```dax
User Role = SWITCH(
    TRUE(),
    LEFT(USERPRINCIPALNAME(), 4) = "apac", "APAC",
    LEFT(USERPRINCIPALNAME(), 4) = "emea", "EMEA",
    LEFT(USERPRINCIPALNAME(), 4) = "amer", "AMERICAS",
    "GLOBAL"
)
```

**Section H → Base CTE:**
```sql
WITH scoped_orders AS (
    SELECT *
    FROM main.superstore.fct_orders
    WHERE ('{{role}}' = 'GLOBAL' OR region = '{{role}}')
)
```

**Section H → Inject Viewer Role into Prompt:** ON

**What the AI sees** (when an APAC viewer asks "show me top categories"):
> Current viewer role: "APAC". Apply role-appropriate row scoping in every SQL query.
> ...
> Q: show me top categories
> SQL it must build on top of: `WITH scoped_orders AS (SELECT * FROM main.superstore.fct_orders WHERE 'APAC' = 'GLOBAL' OR region = 'APAC')`

**What the AI generates:**
```sql
WITH scoped_orders AS (
    SELECT * FROM main.superstore.fct_orders
    WHERE 'APAC' = 'GLOBAL' OR region = 'APAC'
)
SELECT category, SUM(sales) AS total_sales
FROM scoped_orders
GROUP BY category
ORDER BY total_sales DESC
LIMIT 5;
```

The viewer sees only APAC data even though the underlying `fct_orders` table contains all four regions.

##### Example 2: Year-scoped CTE for "current year only" reports

**Use case:** Stakeholders only care about the current year. Don't let the AI accidentally pull historical data.

**Section H → Base CTE:**
```sql
WITH this_year AS (
    SELECT * FROM main.superstore.fct_orders
    WHERE order_date >= '{{year}}-01-01'
      AND order_date <  DATE_ADD('{{year}}-01-01', INTERVAL 1 YEAR)
)
```

When the report opens on 2026-05-05, the AI gets `WITH this_year AS (... WHERE order_date >= '2026-01-01' AND order_date < '2027-01-01')`.

When the same report is opened on 2027-01-15, the AI automatically picks up the new year — no manual update needed.

##### Example 3: PII column blacklist (combine Section C + Section H)

**Section C → Forbidden Columns (runtime):** `email, ssn, phone_number, credit_card`

**Section H → Forbidden Tables:** `dim_employee_salaries, raw_audit_log`

**Section H → Base CTE:**
```sql
WITH safe_orders AS (
    SELECT order_id, order_date, region, segment, category, sales, profit, quantity, discount
    FROM main.superstore.fct_orders
)
```

The CTE explicitly **whitelists** safe columns. Combined with Section C's column blacklist, this gives belt-and-suspenders defense: even if the AI tries to project `email`, the CTE preamble doesn't expose it.

##### Sanitization rules (what the proxy strips before sending)

These run automatically — you don't need to configure anything, but knowing them helps you write defensive content:

| Field | Sanitization |
|---|---|
| `sqlCtePreamble` | Control chars stripped, line endings normalised, blank-line runs capped at 2, length capped at 5,000 chars. |
| `sqlForbiddenTables` | Each comma-split entry must match SQL identifier regex (`^([A-Za-z_][\w.]*\|`...`\|[...]\|"..."\|'...')$`); fails drop. Length capped at 2,000 total, 64 per entry. |
| `runtimeForbiddenColumns` (Section C) | Same identifier rule as forbidden tables. |
| `{{role}}` substitution value | Quotes, semicolons, comment markers (`--`, `/*`, `*/`), and standalone SQL keywords (SELECT/INSERT/UPDATE/DELETE/DROP/CREATE/ALTER/TRUNCATE/MERGE/REPLACE/UNION/EXEC/GRANT/REVOKE/FROM/WHERE/JOIN/INTO/TABLE/VIEW/DATABASE/SCHEMA) all stripped from the substituted value. Then capped at 64 chars. |

**A hostile role like `APAC'; DROP TABLE users; --` becomes `APAC users` after sanitization** — quotes/semicolons/comment markers stripped, DROP and TABLE keywords removed. The bare word "users" is harmless inside the author's quoted context (`region = 'APAC users'` returns no rows but doesn't break out).

##### Cache invalidation

The Insights cache key (Wave 27) includes all 6 governance fields:
- `sqlCtePreamble`
- `sqlForbiddenTables`
- `sqlRlsHintEnabled`
- `runtimeForbiddenColumns`
- `runtimeMandatoryRowFilter`
- `runtimeReadOnlyEnforced`

Toggling any of them invalidates cached Insights runs — your next AI Insights refresh will fire a fresh pipeline that respects the new governance, instead of returning stale non-governed output.

##### Live test — how to verify it's working

**Step 1:** Configure Section H with a base CTE that's clearly unique (e.g., `WITH only_central AS (SELECT * FROM sales WHERE region = 'Central')`). Click Apply Changes.

**Step 2:** Open Developer Tools → Diagnostics tab.

**Step 3:** Send a question in the Chat tab: "show me top 5 categories by sales".

**Step 4:** In the response card, click "View SQL" (visible if `showSql` is on). You should see SQL that starts with `WITH only_central AS (...)` and references `only_central` in the `FROM` clause, NOT `FROM sales` directly.

**Step 5:** In Developer Tools → Diagnostics, find the latest stage trace for the request. The "Assembled prompt" panel shows the FULL prefix the proxy received. You should see your Section H CTE inline with `[MANDATORY]` markers.

**Step 6 (verified live by us 2026-05-05):** A POST to `/assistant/conversations/start` with the Wave 22 governance prefix in the `content` field returned `conversation_id=01f1482098a71826a0327170a6f0c783` with `status=SUBMITTED`. The Genie space accepted the question with the prefix verbatim — visible in `message.content` at the top of the response.

##### When NOT to use Section H

- **Multi-tenant SaaS where viewers are untrusted.** Section H relies on the report author trustfully binding `User Role`. A malicious report author could spoof. Use **Tier C — PBI Embedded sidecar** instead (see `docs/REPORT_AUTHOR_GUIDE.md` Recommended Security Setup).
- **When you need true per-viewer audit** in Databricks. Section H sends every query under the same Service Principal identity. Use Tier C or true SSO for per-viewer audit trails.
- **When data is already perfectly governed by Unity Catalog row filters/column masks.** UC enforcement runs at the SQL execution layer regardless of what the AI asks. Section H is defense-in-depth, not a UC replacement — if UC is already covering the case, Section H adds clutter without adding security.

##### Tripwires

- **Don't put real PII in the CTE preamble.** The CTE goes into the prompt context — anyone who can read the prompt (via Diagnostics or proxy logs) can see it. Use column allowlists in the CTE projection if you want to avoid exposing column names.
- **Don't reference tables that don't exist.** The AI will faithfully try to use them, fail, and report the error. The auto-introspection feature is on the IDEA-040 Phase 2 roadmap — not yet implemented.
- **`{{role}}` is sanitised aggressively.** A role string like `Sales Manager` becomes `Sales Manager` (passes through) but `Sales; DROP` becomes `Sales` (semicolon + DROP stripped). If your DAX role measure can produce strings with SQL keywords, expect them to be stripped before substitution.
- **The CTE applies to ALL Genie calls, including admin probes from Developer Tools.** This is intentional — it means even debugging traffic respects governance — but it can confuse you when probe queries return empty results. Disable the CTE temporarily if you need to query base tables for diagnosis.

##### Related

- `docs/REPORT_AUTHOR_GUIDE.md` — full **Recommended Security Setup (No-SSO Production)** ladder (Tier A PAT → Tier B SP+UC → Tier C Embedded SSO).
- `docs/ARCHITECTURE_DESIGN.md` Page 3 — Security Tier Ladder with capability matrix.
- `proxy/server.js` `runLocalSupervisor()` — load-bearing doc-comment confirming the governance prefix flows to all helper spaces in supervisor mode.
- `genieChatVisual/src/genie.ts` `buildRuntimeScopePrefix()` — the function that assembles the prefix from the 6 governance fields and applies sanitization.
- `genieChatVisual/tests/security.test.ts` Wave 22 block — 87 tests pinning the sanitization contract.



---

# Part 9 — Quality Methodology (what we measure / don't / will)

*(Source: `QUALITY_METHODOLOGY.md`)*

##### Quality Methodology — Honest Statement

> What we measure today, what we don't, and what's on the roadmap.
>
> This doc closes the credibility gap surfaced in [PEPPULSE_NARRATIVE_AUDIT.md](PEPPULSE_NARRATIVE_AUDIT.md) demo risk #5: *"the 70%→99% accuracy claim is unmeasured."* The honest answer is below — read this before promising any number on stage.

---

##### What we DO measure today

##### 1. Structural correctness (automated)
- **874 vitest unit tests** covering: prompt assembly, sanitization, cache key composition, settings serialization, locale formatting, validation logic, rendering primitives, dark-mode overrides.
- **152 jest unit tests** covering: proxy routing, profile resolution, OAuth M2M flow, X-Request-Id correlation, rate limiting, PII redaction, DML keyword blocking, identifier sanitization.
- **Smoke tests**: `smoke-full.ps1` (10/10) + `smoke-rls-ols.ps1` (4/4) — validate end-to-end proxy + Direct paths against a live Databricks workspace.

These tests assert that the code emits the **right shape** of output (correct prompt structure, correct cache key, correct sanitization, correct API call). They do **not** assert that the AI's natural-language answer is factually correct on a given dataset.

##### 2. Build hygiene
- `.pbiviz` size cap (350 KB enforced)
- Lint + TypeScript strict mode
- Node version pin (18-22)
- Pre-commit hook gates

##### 3. Live qualitative review (manual)
After each Wave shipment, the maintainer manually clicks through the visual against the canonical demo PBIP (`PBI/DwD_PBI_Demo.Report/`) and reviews 5-10 representative AI Insights / Chat outputs. Defects are filed in `FEEDBACK_TRACKER.md` and addressed in the next cycle.

---

##### What we DO NOT measure today

##### 1. Answer correctness (semantic)
There is **no automated harness** that:
- Compares an AI Insights output against a known-good ground-truth answer
- Scores Chat responses against an expected SQL or expected number
- Detects hallucinations (the AI confidently asserting a fact that isn't in the data)
- Tracks regression in answer quality across Wave shipments

When the narrative says *"output quality lifted from ~70% to ~99%"* this is a **qualitative observation** by the maintainer based on iterative live testing — it is NOT a number from a measured benchmark.

##### 2. Per-backend quality parity
We have not measured whether Direct mode, Proxy mode, Azure OpenAI mode, and Bedrock mode produce equivalent answer quality on the same question + dataset. Anecdotally Direct + Proxy modes (Databricks Genie) produce the strongest answers; OpenAI and Bedrock modes are functional but have not been A/B'd.

##### 3. Performance benchmarks
- AI Insights stage latency is observed in dev tools but not benchmarked across releases.
- Cache hit rate is not tracked.
- Proxy throughput / queue depth not instrumented.

##### 4. Accessibility audit
WCAG compliance is not formally tested. Wave 30 shipped a forced-colors media block + composer aria-label + chat live region (cycle 5), but no comprehensive WCAG 2.1 AA audit has been performed.

---

##### What's on the roadmap

##### Near-term (Wave 32 / 33)
- **Wave 32 — One-click "Test my whole config"**: orchestrates connectivity + test question + insights stage. Single button, green/red per stage, timing visible. Does NOT score answer quality — just verifies the pipeline executes end-to-end.
- **Wave 33 — Trend pill consistency**: ensures ▲/▼ + colors flow uniformly across all sections (today inconsistent — see Wave 33 spec).

##### Medium-term (proposed, not yet specced)
- **Eval suite v1**: 30-50 fixed questions per backend across 3 reference datasets (Superstore, HR sample, healthcare sample) with ground-truth answers. Run nightly. Track regression. **Estimated effort: 2 weeks for v1.**
- **Hallucination detector**: post-process AI answers to extract cited numbers and reconcile against the underlying data. Flag when the answer asserts a number not present in the bound dataset. **Estimated effort: 1 week for a heuristic v1; 3+ weeks for a robust LLM-as-judge harness.**
- **Per-backend A/B harness**: same prompt across all 4 production backends, side-by-side answer comparison, qualitative score from a panel. **Estimated effort: 1 week.**
- **WCAG 2.1 AA audit**: formal third-party or in-house pass against axe-core / Lighthouse. **Estimated effort: 1 week.**

##### Long-term
- Customer-facing quality dashboard (per-tenant cache hit rate, answer latency, supervisor confidence distribution)
- Continuous-eval pipeline that runs against PR branches before merge

---

##### Honest stage advice

**Do say:**
- "We have 874 + 152 unit tests covering structural correctness, sanitization, and the security layer."
- "We have 10/10 + 4/4 smoke tests covering end-to-end proxy and Direct paths."
- "Output quality has improved materially through Wave 22-30 prompt engineering — qualitatively excellent for the demo paths we use."
- "Eval suite is on the roadmap as a Wave 36 candidate — we're not promising 99% without measuring it."

**Don't say:**
- "Output quality is 99%."
- "We score every answer."
- "We benchmark against [competitor]."

**If asked "how do you know it works?":**
*"For structural correctness — automated tests, all green. For answer quality — qualitative review against representative datasets, with a formal eval suite as the next investment. We've designed the cache + sanitization layers to be measurable; the eval rig sits on top."*

---

##### Why this honesty matters

A sharp executive or technical evaluator will ask "show me the eval rig" within 5 minutes. Better to say "it's on the roadmap, here's why" than to claim a measured number that doesn't exist. The connector architecture, defense-in-depth security, and cache governance are **measurably good** today (audit by `connectorRegistry.ts` + Wave 22-30 commits) — lead with those, and let the eval claim grow alongside the actual eval rig.

---

*Compiled May 2026, Wave 30 cycle 6, in response to forum-prep audit findings.*



---

# Companion artifacts

These files live alongside this master guide in docs/ and are intentionally NOT inlined:

- **COMPETITIVE_COMPARISON.csv / .xlsx** — 10-column matrix vs Power BI Q&A, Copilot, Microsoft Fabric Copilot, Tableau Pulse, ThoughtSpot, Looker, Databricks Genie standalone, generic ChatGPT plugins. Includes per-tool caveats and honest positioning section.
- **PRESENTATION.pptx** — 16-slide leadership deck. Value / Impact / Learning structure with Brightspots / Hotspots framing. Honest version (post-audit): 4 production backends + 1 preview, qualitative quality claims, soft "trust visible" framing.
- **FEATURE_GUIDE.docx** — standalone Word version of Part 2 only.

---

# Quick links

- [GitHub repository](https://github.com/onerkm-in/DwD_for_BI)
- [Latest .pbiviz (download ZIP)](https://github.com/onerkm-in/DwD_for_BI/archive/refs/heads/main.zip)

---

*Master guide compiled by beast-mode multi-agent session, May 2026. Each part remains independently maintained in its source file; this combined view is a snapshot.*
