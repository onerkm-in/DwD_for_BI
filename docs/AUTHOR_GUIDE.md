# PepPulse — Author & Operations Guide (Consolidated)

> **Single combined operational guide for report authors, operators, and contributors.**
>
> This document is the OPERATIONAL combined doc — feature walkthrough, author best-practice checklist, governance deep-dive, multi-space setup, AI Gateway preview, prompt library, brand voice, live-test checklist, Azure deployment runbook, and the Genie formatting prompt reference all in one navigable file.
>
> For the FORUM-FACING combined narrative (executive-style stitched copy), see [`MASTER_GUIDE.md`](MASTER_GUIDE.md). They serve different audiences: AUTHOR_GUIDE = operational reference; MASTER_GUIDE = forum demo snapshot.
>
> **Cross-references:** [`INDEX.md`](INDEX.md) (the master navigator), [`ARCHITECTURE.md`](ARCHITECTURE.md), [`ROADMAP.md`](ROADMAP.md), [`HANDOVER.md`](HANDOVER.md), [`CONTINUITY.md`](CONTINUITY.md), [`RELEASE.md`](RELEASE.md), [`SECURITY_REVIEW.md`](SECURITY_REVIEW.md).


---

## Part 1 — Feature Walkthrough (flagship)

*Source: `docs/FEATURE_GUIDE.md` — original title: "Feature Guide — AI Assistant for Power BI".*

## Feature Guide — AI Assistant for Power BI

> A plain-English walkthrough of every feature in the visual, with worked examples. Aimed at report authors, demo presenters, and anyone evaluating PepPulse.
>
> **Last updated:** 2026-05-06 (Wave 30)

---

### What this is in one paragraph

A Power BI custom visual that embeds a **natural-language AI backend** directly inside a Power BI report. Viewers either let it auto-generate descriptive analytics on whatever data is bound to the visual (the **AI Insights** tab) or ask their own questions in plain English (the **Chat** tab). The visual is **backend-agnostic** — it can connect to Databricks Genie (one of the supported backends today), Databricks AI Gateway (MCP), Azure OpenAI, or AWS Bedrock. The same Setup tab + Insights pipeline + Chat experience work identically across backends; only the connection routing changes.

---

### The two tabs

#### AI Insights (default landing tab)
When the visual loads, it auto-runs a 5-stage pipeline:
1. **HEADLINE** — the one-sentence "what's the story"
2. **KPI SNAPSHOT** — top metrics with trend arrows
3. **TRENDS** — what changed period over period
4. **OPPORTUNITIES** — actionable findings
5. **RECOMMENDED ACTIONS** — imperative-verb next steps

Result is **cached for 30 min** so navigating away and back doesn't re-burn Genie calls.

#### Chat
Free-form Q&A. Viewer types a question, gets back a narrative + table + chart + SQL + trace (toggleable views). Conversation persists across the session.

---

### Connection modes

The visual supports four production-wired connection modes plus one preview mode. Pick one based on where your AI backend lives. All production modes expose the same Chat + AI Insights experience to the viewer:

| Mode | Backend | Status | What it is | When to use |
|---|---|---|---|---|
| **Direct** | Databricks Genie | ✅ Production | Browser → Databricks REST with your PAT | Lab / dev only — token sits in the .pbix |
| **Proxy** | Databricks Genie | ✅ Production | Local Express proxy at `127.0.0.1:8787` brokers calls | **Default for production** — secrets stay server-side, CORS bypass, profile routing |
| **Azure OpenAI** | Azure OpenAI | ✅ Production | Azure OpenAI endpoint with your grounding data | Non-Databricks LLM with your data |
| **AWS Bedrock** | Bedrock Knowledge Base | ✅ Production | Bedrock RetrieveAndGenerate / InvokeModel | Same idea, AWS side |
| **Gateway (MCP)** | Databricks AI Gateway | 🟡 Preview (descriptor present, end-to-end wiring in flight — see [GATEWAY_MCP.md](AUTHOR_GUIDE.md)) | AI Gateway endpoint with MCP tool calls | Org has standardized on AI Gateway — wait for full wiring before production use |

Switching between **production** modes is a Setup-tab change, not a code change. The visual takes care of the request shape, response normalization, and error mapping per backend.

---

### Setup tab — section by section

The Setup tab opens when you click the gear / Connected pill. Each section is collapsible. Status pills (green = configured, yellow = optional, red = needs attention) sit on every section header.

#### Section 0 — Connection
**What:** Pick one of the five connection modes (above) and fill in the host + auth for that backend.

**Example:** For the Proxy mode (Databricks Genie via local proxy) you fill in `apiBaseUrl: http://127.0.0.1:8787` and a `proxyKey` (the shared key). For Azure OpenAI you fill in the endpoint URL + deployment name + key. The Setup tab reveals only the fields the chosen backend needs.

**Why it matters:** This is the only section the visual *requires* to function. Switching backends later is a single dropdown change.

---

#### Section A — Profile & Identity
**What:** Pick which AI workspace (Genie space, Bedrock KB, Azure deployment, etc.) to talk to. Optionally bind a User Role measure for per-viewer personalization.

**Example:** For Databricks Genie, set `spaceId` to your Sales Genie space and `assistantProfile` to "sales" so the proxy routes correctly. For Azure OpenAI, set the deployment name. Bind your model's `Current User Role` measure to the User Role data role. Now answers reflect "you" — your region, your team — regardless of which backend serves them.

**Why it matters:** This is what makes one report personalized to many viewers without per-user setup, on any backend.

---

#### Section A — AI Insights authoring (Authoring Mode + Analytics Domain + Custom Sections)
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

#### Section B — Knowledge Base (chart / stat / reporting rules)
**What:** Toggles that govern how Genie should think about your data — chart conventions, statistical defaults, reporting standards. Shared across all stages.

**Example:** Toggle "Use IBCS variance notation" → all variance bridges in TRENDS and Variance sections use the IBCS SUCCESS rules colors and ▲/▼ glyphs.

**Why it matters:** Set once, applies everywhere — eliminates per-section repetition.

---

#### Section C — Runtime Scope (governance)
**What:** Soft governance layer — forbidden columns, mandatory row filter, read-only enforcement. These get **prepended to every AI request** as a scope prefix, regardless of backend.

**Example:** Set forbidden columns to `email, phone, ssn`. Now when a viewer asks "show me top 10 customers", the AI's answer omits the PII columns even though they exist in the table. This is a *prompt-level* guardrail — the underlying data platform's RBAC still owns the hard line.

**Why it matters:** Defense in depth. The sanitization layer ensures these inputs can't be subverted by prompt injection.

---

#### Section D — Multi-workspace slots (1-4 AI workspaces)
**What:** Configure up to 4 AI workspaces — Customer / HSE / Sales / Operations etc. Each slot has its own label, profile, workspace ID, optional host override. Most useful with Databricks Genie multi-space, but the slot model works with any backend that supports per-domain workspaces.

**Example:** A leadership report can show 4 tabs: one per business domain. Each viewer's question routes to the right workspace, no domain bleed.

**Why it matters:** Lets one visual serve cross-functional teams without 4 separate visuals.

---

#### Section E — Supervisor (orchestration)
**What:** Either point at a remote orchestration agent (e.g. Databricks Mosaic AI Supervisor) OR rely on the proxy's local "fuse" step that synthesizes answers from multiple workspaces (cheaper alternative, works across any backend mix).

**Example:** Viewer asks *"How is the business doing?"* — supervisor calls Sales, HSE, and Customer workspaces in parallel, then synthesizes: "Sales is up 12% but HSE incidents rose; customer NPS held flat." One unified answer instead of 3 separate ones.

**Why it matters:** The killer feature for executives who don't want to switch tabs.

---

#### Section F — Backend orchestration (cost & policy)
**What:** Per-stage timeout, retry policy, batch sizing, rate-limit pacing. Most authors leave defaults.

**Why it matters:** Tunable for high-traffic reports.

---

#### Section G — Workspace sync
**What:** Push your visual's local workspace metadata (sample questions, glossary, instructions) UP to the AI platform, or pull theirs DOWN. Currently wired for Databricks Genie; same shape works for any backend that exposes a workspace metadata API.

**Example:** You've curated 20 great sample questions in the visual. Click "Push to AI workspace" — they appear in the native Databricks Genie UI for everyone in your org. Now the work is reusable beyond Power BI.

**Why it matters:** Closes the loop between report-author work and the underlying AI platform — your governance work doesn't get trapped in the visual.

---

#### Section H — SQL Configuration (the powerhouse)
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

Full doc: [SECTION_H_SQL_CONFIGURATION.md](AUTHOR_GUIDE.md).

---

### Power features (the demo gold)

#### Multi-workspace sync mode
**What:** Toggle on the Chat tab — your question fans out to all configured workspaces simultaneously, side-by-side panes show each one's answer. Workspaces can be on the same backend (e.g., 4 Databricks Genie spaces) or even mixed across backends.

**Example:** Ask *"Top 5 issues this week"* across Sales / HSE / Customer panes. Three perspectives, one click.

---

#### Compare mode (AI Insights)
**What:** Side-by-side AI Insights for two scopes (e.g., East vs West region, Q1 vs Q4).

**Example:** Set Compare to "Region: East vs West". Insights tab now shows two columns. Yellow highlights call out the largest deltas.

---

#### Supervisor mode
Already covered in Section E — orchestrates 3-4 workspaces and returns one synthesized answer with a confidence score.

---

#### Confidence score
**What:** Every answer gets a 0-100 score with a business-language reason ("Numbers reconcile across breakdowns" / "Source SQL hit a single fact table" / etc.). Asynchronous — doesn't block render.

**Example:** "Sales answer: 84% confidence — high alignment between the totals and the breakdowns." Builds viewer trust.

---

#### Confidence panel
Click the confidence pill to open a session-wide log of every score with reasons. Spot patterns ("supervisor mode answers consistently lower than single-workspace" → maybe revisit fusion prompt).

---

### Governance & security

| Layer | What it does |
|---|---|
| **Wave 22 sanitization** | Strips control chars, blocks DML keywords, escapes template variables in every Section C input. The prompt-injection moat. |
| **Section C runtime scope** | Soft prompt-level governance (forbidden columns, row filter, read-only). |
| **Section H SQL Configuration** | CTE pre-filter + forbidden tables. The data-shape guardrail. |
| **Wave 28 PII redaction** | Proxy strips emails, phone numbers, tokens from feedback logs and error messages. |
| **Direct-mode error redaction** | Even in Direct mode, error messages are sanitized before reaching the chat bubble — no PAT leaks. |
| **Setup access toggle** | `setupAccessEnabled` hides the Setup tab from non-author viewers. **Defaults to OFF — viewers cannot see the security posture inline.** Authors who want viewers to see scope/governance posture must turn this on, which exposes the full Setup tab; alternatively, surface scope context inside report-level annotations. (See HOTSPOT in `docs/PEPPULSE_NARRATIVE_AUDIT.md`.) |

---

### Performance features

| Feature | What it does |
|---|---|
| **AI Insights cache** | 30-min TTL, two-tier (memory + localStorage). Cache key includes a schema fingerprint so swapping bound fields invalidates correctly. |
| **Lazy-loading** | Compare-mode panel and SQL formatter (~80 KB) load on demand, keeping the .pbiviz under 250 KB. |
| **Inter-batch pacing** | Insights stages run in pairs with a 2-second pause between batches to stay under per-backend rate limits (e.g., Databricks' 5 req/min/workspace). UI surfaces "Pacing requests…" so it doesn't look stuck. |
| **Adaptive long-poll** | Long-running queries poll back off intelligently as they take longer. |
| **HTTP keep-alive** | Proxy reuses upstream connections — saves ~200ms per request. |

---

### Customization

| Feature | What it does |
|---|---|
| **Theme** | Auto-picks light/dark from Power BI; respects your report color palette via CSS custom properties. |
| **Header toggle** | `showHeader` hides the entire visual header strip when you want the visual to feel native to the canvas. |
| **Header Icon picker** | 6 inline-SVG presets (chat / sparkle / brain / bolt / chat+sparkle / none). Default = chat+sparkle. |
| **Compact mode** | Auto-tightens padding when the visual is sized small. |
| **UI scale** | Manual override for compact / standard / comfortable density. |

---

### Author tools (the gear modal)

| Tool | Use it for |
|---|---|
| **Diagnostics** | See exactly what context + filters + role get sent to the AI backend on the next call. Trim noise here. |
| **Session Log** | Every API call, error, retry, cache hit/miss. Exportable. |
| **Test Connection** | One-click connectivity probe. |
| **Test Question** | Sends a lightweight validation question end-to-end. |
| **Proxy Health** | Live status of your proxy. |
| **Reset Defaults (per section)** | Roll back any section without touching others. Confirmation modal so misclicks don't erase work. |

---

### What's coming next

Roadmap items being planned:
- **Wave 31** — Single source of truth for config (visual settings push to proxy via inline headers, no manual config.json sync)
- **Wave 32** — First-time setup wizard + recipe library + one-click "Test my whole config" + Authoring Mode mode-aware progressive disclosure (so picking AI-assisted promotes "Suggest from data" to position 2 and hides the manual JSON editor by default). See [WAVE_32_SPEC.md](ROADMAP.md).
- **Wave 33** — Dark mode parity sweep + viewer-facing scope/governance pill (closes the "trust visible to viewers" gap surfaced in [PEPPULSE_NARRATIVE_AUDIT.md](ROADMAP.md)) + trend-pill consistency fix (▲/▼/▬ + colors flow uniformly across HEADLINE / TRENDS / tables / KPI tiles, with neutral fallback when no prior-period delta)
- **Wave 34** — Multi-source AI workspace support
- **Wave 35 — Custom SQL Authoring Mode** — fourth Authoring Mode where each section is a direct SQL query (deterministic KPIs, no AI variance). Stacks with Section H CTE governance. Killer for regulatory / financial-close numbers that must be exact. ~7 dev-days. See [WAVE_35_SPEC.md](ROADMAP.md).
- **Azure App Service** deployment template (proxy in the cloud, secrets in Key Vault, Managed Identity for auth)

---

### Cross-references

- [REPORT_AUTHOR_GUIDE.md](AUTHOR_GUIDE.md) — author checklist + prompt engineering best practices
- [SECTION_H_SQL_CONFIGURATION.md](AUTHOR_GUIDE.md) — full Section H reference with 8-row coverage matrix
- [ARCHITECTURE_DESIGN.md](ARCHITECTURE.md) — system topology + cost ladder + security tiers
- [MULTI_GENIE_SPACES_SETUP.md](AUTHOR_GUIDE.md) — multi-space deep dive
- [GATEWAY_MCP.md](AUTHOR_GUIDE.md) — AI Gateway / MCP transport (preview status)
- [HANDOVER.md](../HANDOVER.md) — chronological session-by-session shipment log

**Forum-prep package (added May 2026):**
- [PEPPULSE_NARRATIVE_AUDIT.md](ROADMAP.md) — honest alignment check between executive narrative and what the code does
- [WAVE_32_SPEC.md](ROADMAP.md) — onboarding wizard + recipe library + Authoring Mode UX + parameterized presets (~10 dev-days)
- [WAVE_35_SPEC.md](ROADMAP.md) — Custom SQL Authoring Mode (~7-8 dev-days)
- [UX_RESEQUENCING_AUDIT.md](ROADMAP.md) — feature ordering recommendations for AI Insights / Chat / Setup
- [ANALYTICS_DOMAIN_TAXONOMY.md](ANALYTICS_DOMAIN_TAXONOMY.md) — research-backed canonical Domain list (18 entries with citations: APQC PCF, Gartner, IBCS, Microsoft Fabric Industry Solutions, Bersin People Analytics, OECD ESG, ITIL 4)
- [INSIGHTS_SECTION_TAXONOMY.md](INSIGHTS_SECTION_TAXONOMY.md) — research-backed canonical Section archetype library (22 entries with citations: Minto Pyramid, BLUF, SWOT/Humphrey, BCG/Henderson, OKR/Doerr, AARRR/McClure, RFM/Hughes, Pareto/Juran, IBCS/Hichert, Few)
- [COMPETITIVE_COMPARISON.csv](COMPETITIVE_COMPARISON.csv) / [.xlsx](COMPETITIVE_COMPARISON.xlsx) — vs Power BI Q&A, Copilot, Tableau Pulse, ThoughtSpot, Looker, Databricks standalone
- [PRESENTATION.pptx](PRESENTATION.pptx) — leadership deck

---

*Questions or gaps? Open an issue or ping the maintainer.*


---

## Part 2 — Report Author — Configuration & Best Practices

*Source: `docs/REPORT_AUTHOR_GUIDE.md` — original title: "Genie for Power BI — Report Author Guide".*

## Genie for Power BI — Report Author Guide

> Last updated: 2026-05-04 (Wave 30 cycle 4)

### What's New (Waves 22–30 — May 2026)

- **Wave 22 — Runtime-scope hardening**: Section C custom inputs are sanitized (newlines, quotes, DML keywords stripped) before joining the Genie prompt. 41 new security tests in `genieChatVisual/tests/security.test.ts`.
- **Wave 23 — Compare view**: AI Insights gained a side-by-side Compare panel (e.g., region vs region) lazy-loaded to keep the .pbiviz under cap.
- **Wave 24 — Metric direction**: ▲/▼/▬ trend glyphs are now data-driven from a numeric `metric_direction` field rather than emoji parsing.
- **Wave 25 — Lazy load**: Compare and supervisor panels are dynamic-imported (`tsconfig.module=esnext` required).
- **Wave 26 — RECOMMENDED ACTIONS**: AI Insights cards surface a structured action list, not just narrative.
- **Wave 27 — Cache governance**: Insights cache fingerprint is locked at `${spaceId}|${stageHash}|${schemaHash}|${themeIndependent}` — theme switches no longer invalidate cache.
- **Wave 28 — Tier B + tracing**: OAuth M2M / Service Principal is shipped on the proxy; cross-system `X-Request-Id` flows visual → proxy → Databricks for log correlation.
- **Wave 29 — i18n + unsaved-changes guard**: Locale-aware number/date formatters; Setup tab warns before discarding edits; Reset to defaults per section.
- **Wave 30 — Header presentation controls**: Independent `showHeader` toggle + 6-option `headerIconStyle` SVG picker (chat / sparkle / brain / bolt / chat+sparkle / none). Direct-mode error mapping is friendly and PII-redacted.

See [SECTION_H_SQL_CONFIGURATION.md](AUTHOR_GUIDE.md) for the CTE preamble + viewer role injection mechanics introduced in Wave 21.

### What's New (April 2026)

- **AI Insights tab** — auto-generates descriptive analytics on visual load using bound fields (default landing tab)
- **Custom AI Insights prompt** — optional format-pane setting to override auto-generated analytics
- **Two-tab layout** — ✨ AI Insights (default) | 💬 Chat. Agent tab removed
- **Gear icon** — always visible next to Connected badge; opens dev tools modal with Diagnostics + Session Log
- **Scrollable chat** — suggestions and filters now scroll with messages; only the compose bar stays fixed
- **Compact compose bar** — hint text moved to tooltip; reduced padding
- **Merged status indicator** — status text merged into message card spinner for cleaner UX
- **Query result rendering** — Genie answers include tables, charts, and SQL alongside narrative text
- **View toggles on all tabs** — switch between Narrative, Table, Chart, SQL, and Trace on any response
- **Chart types** — bar, line, area, donut, and clustered bar with automatic type detection
- **Animated loading** — spinner with live processing steps (Asking AI → Executing query → Done)
- **Markdown narrative** — bold text, bullet lists, and trend indicators (▲/▼) rendered properly
- **Context-aware copy** — copies SQL on SQL tab, CSV on table tab, narrative text otherwise
- **Custom chart tooltip** — compact HTML tooltip replacing native browser tooltip
- **X-axis label rotation** — -35° rotation for readability on dense charts
- **Proxy query enrichment** — proxy automatically fetches and inlines query result data
- **Planned setup experience** — operational Genie settings are moving toward an in-visual Setup tab, with the Power BI format pane reserved for appearance and header/layout controls

---

### Best Practices: Context & Prompt Engineering

#### Why it matters
Efficient context and prompt construction directly impact Genie’s performance, cost, and answer quality. Large, noisy, or redundant context slows down AI Insights and increases latency/cost. Well-structured, concise prompts yield faster, more accurate, and more actionable results.

#### Author Checklist
- [ ] **Bind only essential fields**: Add only the dimensions and measures needed for the intended analysis. Avoid over-binding (e.g., all columns) — this bloats context and can confuse the model.
- [ ] **Use clear, business-friendly names**: Rename fields in the semantic model for clarity. Genie uses these names in its answers and prompts.
- [ ] **Leverage User Role**: Bind the User Role measure to tailor context and answers per audience (executive, manager, analyst, frontline, etc.).
- [ ] **Review context preview**: Use the Diagnostics panel (gear icon) to see exactly what context is sent. Remove unnecessary fields or filters.
- [ ] **Test with real filters**: Apply realistic slicers/filters and check that the context remains concise and relevant.
- [ ] **Redact sensitive data**: Genie auto-redacts emails/phones, but avoid binding PII fields unless required for analysis.
- [ ] **Keep custom prompts focused**: If overriding the AI Insights prompt, be specific about the analysis needed. Avoid vague or open-ended instructions.
- [ ] **Iterate and validate**: Use the Session Log to review prompt/response pairs. Refine bindings and prompts based on answer quality and latency.

#### Prompt Engineering Guidelines
- **Structure matters**: Prompts are built in sections (e.g., context, filters, user role, question). Each section should be clear and minimal.
- **Mandatory scope**: Filters and slicers are always included as a dedicated section. Avoid duplicating this info elsewhere in the prompt.
- **Section ordering**: Use the default order (context → filters → user role → question) for best results.
- **Truncation logic**: Genie will automatically truncate context if it exceeds model limits, prioritizing mandatory scope and user question. Authors should still aim to keep context lean.
- **Progressive rendering**: For large/slow queries, Genie streams partial results. Authors should design prompts to allow for partial, progressive answers when possible.

---

### Quick Start

1. Add the **Genie for Power BI** visual to your report canvas
2. Configure the Databricks connection in the format pane (Workspace URL, proxy or token)
3. Optionally bind **Dimensions**, **Measures**, and **User Role** to enrich the assistant's context

---

### Configuration UX Direction

The current visual exposes operational settings in Power BI's format pane. This is functional, but it becomes cluttered as connection modes, proxy profiles, supervisor options, multi-space bindings, security posture, and feature flags grow.

The planned product direction is:

- **Power BI format pane**: keep presentation controls only, such as Appearance, Header & Layout, report-theme behaviour, UI scale, compact mode, and a toggle to show setup access.
- **In-visual Setup tab**: move operational configuration here. The Setup tab will live inside the existing status/developer modal and appear only when setup access is enabled.
- **Status capsule entry point**: clicking the Connected / Supervisor status capsule should open Diagnostics, Session Log, and Setup. This avoids adding another always-visible header icon.
- **Author-visible secrets**: PAT and shared-secret fields remain available for developers/report authors. They should be masked by default and support a reveal toggle. Production managed-service deployments should prefer proxy-side profiles and avoid returning proxy-side tokens to the visual.
- **Proxy profile discovery**: instead of typing blind profile keys, report authors should be able to select safe profile metadata exposed by the proxy, such as profile name, host domain, warehouse ID, and masked space ID.

Until this migration lands, use the existing **Genie Settings** groups in the Power BI format pane.

---

### Data Field Bindings

The visual has three field wells you can drag columns/measures into:

| Field Well | Required? | Purpose |
|---|---|---|
| **Dimension (for context)** | Optional | Business dimensions (Region, Product, Segment). Lets the assistant explain answers in the context of selected or filtered data |
| **Measure (for context)** | Optional | KPIs and metrics (Sales, Profit, Margin). Lets the assistant reference actual numbers when answering |
| **User Role (dynamic)** | Optional | A DAX measure that returns the viewer's persona. Drives the visual's UX per user |

---

### Dynamic User Roles

#### What it does

The **User Role** field controls the visual's behaviour for each viewer:

- **Welcome subtitle** adapts to the role
- **Analyst** mode auto-enables SQL and trace panels
- The role label is sent to Genie with every question, so the AI adapts its language, depth, and recommendations to the audience

#### Built-in roles with tailored subtitles

| Role value | Experience |
|---|---|
| `executive` | Board-ready summaries, top risks, top opportunities |
| `manager` | Guided-first business exploration (default) |
| `analyst` | SQL, table, and trace views enabled automatically |
| `frontline` | Action-oriented investigations with practical next steps |

#### Custom roles

You can use **any value** — e.g. `cfo`, `ops`, `sales-rep`, `warehouse-lead`. The visual passes it to Genie as-is, and the AI adapts its response style. Custom roles get a generic subtitle.

---

### How to Set Up Dynamic User Roles

#### Step 1 — Create a Roles table

In your semantic model, create a table that maps users to roles:

| Email | Role |
|---|---|
| `alice@contoso.com` | executive |
| `bob@contoso.com` | analyst |
| `carol@contoso.com` | frontline |

> **Tip:** Enable Row-Level Security (RLS) on this table so each user can only see their own row.

#### Step 2 — Create a DAX measure

```dax
UserRole =
VAR CurrentUser = USERPRINCIPALNAME()
VAR MatchedRole =
    LOOKUPVALUE(
        Roles[Role],
        Roles[Email], CurrentUser
    )
RETURN
    IF(ISBLANK(MatchedRole), "manager", MatchedRole)
```

This returns `"manager"` as a safe default if the user isn't in the Roles table.

#### Step 3 — Bind the measure

Drag the `UserRole` measure into the visual's **User Role (dynamic)** field well.

That's it — each viewer now gets a personalised experience automatically.

---

### Embedded Reports (Service Principal + External IdP)

When a Power BI report is **embedded** in a custom web app (Power BI Embedded / App-Owns-Data), users typically sign in through an external identity provider (Okta, Azure Entra ID, Ping, etc.) rather than Power BI directly. The app then uses a **Service Principal** to generate an embed token on behalf of the viewer.

#### How it works

```
User signs in → Okta / Entra ID / external IdP
  → Your app resolves the user's identity and role
    → App calls Power BI REST API with Service Principal
      → Embed token includes EffectiveIdentity (username + RLS role)
        → Power BI enforces RLS → DAX functions see the injected identity
```

In this flow:

- `USERPRINCIPALNAME()` returns whatever your app passes as `username` in the embed token's effective identity
- `CUSTOMDATA()` returns any extra string your app passes in the `customData` field
- RLS roles filter the data so the viewer only sees their permitted rows

#### Option A — Use CUSTOMDATA (simplest for embedded)

Your app already knows the user's role from the IdP claims (e.g. Okta group, Entra ID app role). Pass it as `customData` in the embed token:

```json
{
  "datasets": ["<dataset-id>"],
  "identities": [{
    "username": "alice@contoso.com",
    "roles": ["Viewers"],
    "datasets": ["<dataset-id>"],
    "customData": "executive"
  }]
}
```

Then use a simpler DAX measure:

```dax
UserRole = CUSTOMDATA()
```

This avoids needing a Roles lookup table entirely — the app injects the role at embed time.

#### Option B — Use the Roles table with injected username

If you prefer to keep role mapping inside the semantic model, use the same `LOOKUPVALUE` approach from the standard setup. The embed token passes the user's email as `username`, and `USERPRINCIPALNAME()` returns it:

```json
{
  "identities": [{
    "username": "alice@contoso.com",
    "roles": ["Viewers"],
    "datasets": ["<dataset-id>"]
  }]
}
```

The DAX measure from Step 2 works unchanged — `USERPRINCIPALNAME()` resolves to `"alice@contoso.com"`, which looks up the role from the Roles table.

#### Option C — Map IdP groups to RLS roles

If your IdP (Okta, Entra ID) already assigns users to groups like `Executives`, `Analysts`, `Frontline`:

1. Create matching RLS roles in the semantic model
2. Your app maps the IdP group to the RLS role name when generating the embed token
3. Pass the role name via `customData`

```dax
UserRole =
IF(
    NOT ISBLANK(CUSTOMDATA()),
    CUSTOMDATA(),
    "manager"
)
```

#### Which approach to use

| Scenario | Recommended approach | DAX function | Needs Roles table? |
|---|---|---|---|
| **Standard PBI Service / Desktop** | Roles table + USERPRINCIPALNAME | `USERPRINCIPALNAME()` | Yes |
| **Embedded — app knows the role** | CUSTOMDATA | `CUSTOMDATA()` | No |
| **Embedded — roles in semantic model** | Roles table + injected username | `USERPRINCIPALNAME()` | Yes |
| **Embedded — IdP group mapping** | CUSTOMDATA from IdP claim | `CUSTOMDATA()` | No |

#### Universal measure (works in both standard and embedded)

If your report needs to work in **both** standard and embedded modes, combine both functions:

```dax
UserRole =
VAR FromCustomData = CUSTOMDATA()
VAR FromLookup =
    LOOKUPVALUE(
        Roles[Role],
        Roles[Email], USERPRINCIPALNAME()
    )
RETURN
    IF(
        NOT ISBLANK(FromCustomData),
        FromCustomData,
        IF(NOT ISBLANK(FromLookup), FromLookup, "manager")
    )
```

This checks `CUSTOMDATA()` first (embedded), then falls back to the Roles table lookup (standard), then defaults to `"manager"`.

> **Key point:** The visual doesn't need to know *how* the role was resolved. It just reads the value from the bound measure. All the identity plumbing happens outside the visual — in the embed token, IdP, and RLS layer.

---

### Fallback Behaviour

If **no measure is bound** to the User Role field well, the visual defaults to `manager`.

Priority order:

```
1. User Role measure (data-driven, per viewer)  →  used if bound
2. Hard default                                  →  "manager"
```

---

### Privacy Controls

| Setting | Effect |
|---|---|
| **Send Report Context To Genie** = ON | Dimensions, measures, filters, and domain guidance are sent with each question |
| **Send Report Context To Genie** = OFF | Only the typed question and optional domain guidance are sent. PBI data stays local |

The visual **always** redacts detected email addresses and phone numbers from context before sending, regardless of this toggle.

---

### Security Posture (Scope-only → UC-enforced)

The visual header carries a small **security badge** that tells every viewer
what trust boundary is in effect. The badge reads live from the **Security
Posture** group in the format pane and changes as you flip toggles.

| Badge | Author declaration | What Genie actually sees |
|---|---|---|
| 🛡 **Scope-only** | `Auth Mode = Shared PAT`, both UC toggles OFF (default) | One service identity for all users. PBI RLS/OLS/`USERPRINCIPALNAME()` roles do **not** reach Genie. PBI page filters, slicers, and cross-filters still flow as an `## ACTIVE FILTERS (MANDATORY SCOPE)` prompt block. |
| 🔒 **UC-enforced (service)** | `Auth Mode = Shared PAT`, `UC Row Filters Enforced` and/or `UC Column Masks Enforced` ON | Same service identity, but the UC row filter / column mask *that is keyed on `current_user()` returns the service principal's permissions for every viewer* — so every user sees the same governed slice. |
| 🔐 **UC-enforced (per-user)** | `Auth Mode = OAuth on-behalf-of` + at least one UC toggle ON | Each request carries the end user's Entra identity; UC row filters + column masks discriminate per user. Requires a proxy build that performs OAuth token exchange (proxy v2). |

> **The toggles describe reality; they do not create it.** Turning the UC
> toggles on without actually deploying Unity Catalog row filters / column
> masks will make the badge lie. Run `scripts/smoke-rls-ols.ps1` after any
> posture change to verify.

#### How to enable UC-enforced (service)

Use this tier when a team wants a single governed data slice for everyone
reading the report.

1. In Databricks, on each table Genie reads, attach a row filter and/or
   column mask. A static example:
   ```sql
   -- Row filter: restrict the service principal to one region
   CREATE OR REPLACE FUNCTION genie_region_filter(region STRING)
   RETURNS BOOLEAN
   RETURN region = 'East';

   ALTER TABLE main.superstore.fct_orders
     SET ROW FILTER genie_region_filter ON (region);

   -- Column mask: hide profit unless the caller is in an allowlist
   CREATE OR REPLACE FUNCTION mask_profit(v DOUBLE)
   RETURNS DOUBLE
   RETURN CASE
     WHEN is_member('genie_margin_admins') THEN v
     ELSE NULL
   END;

   ALTER TABLE main.superstore.fct_orders
     ALTER COLUMN profit SET MASK mask_profit;
   ```
2. Grant the **shared PAT's service principal** membership in whatever UC
   groups the policies expect.
3. In Power BI → format visual → **Genie Settings → Security Posture**:
   - Turn on **UC Row Filters Enforced**.
   - Turn on **UC Column Masks Enforced** (if applicable).
   - Leave **Auth Mode** on `Shared PAT (default)`.
4. Save and flip **Apply / Refresh AI Insights** once so the new posture
   flows into the next Genie prompt.
5. Run `scripts/smoke-rls-ols.ps1` — the script is not fooled by toggles;
   it actually probes Genie and reports whether UC is really enforcing.

#### How to enable UC-enforced (per-user)

Use this tier when a team needs every viewer to see only their own slice
(the real RLS/OLS replacement). This requires a different auth path.

1. **Upgrade the proxy** to a build that supports OAuth on-behalf-of token
   exchange against Entra. The current `proxy/server.js` uses a shared PAT
   and does **not** do OBO; tracked as proxy v2 in the roadmap.
2. Make UC policies keyed on the user, not a static value:
   ```sql
   CREATE OR REPLACE FUNCTION genie_region_filter(region STRING)
   RETURNS BOOLEAN
   RETURN EXISTS (
     SELECT 1 FROM main.superstore.dim_user
     WHERE user_principal_name = current_user()
       AND (region_allowed = 'ALL' OR region_allowed = region)
   );
   ```
3. In Power BI → **Genie Settings → Security Posture**:
   - Turn on **UC Row Filters Enforced** (and masks, if used).
   - Set **Auth Mode** to **OAuth on-behalf-of**.
4. Validate end-to-end with two different PBI accounts; confirm
   `scripts/smoke-rls-ols.ps1` (run under the restricted account) reports
   `ENFORCED` on both probes.

#### What PBI RLS / OLS continues to do

Nothing changes for report visuals *other than this one*. Native tables,
matrices, and charts still obey the semantic model's RLS/OLS roles because
they use Power BI's DAX engine. The Genie visual is simply a different
data path — an external AI/BI service reached over HTTP — and therefore
needs its own enforcement layer, which is UC.

---

### Recommended Security Setup (Production, No-SSO)

True per-viewer SSO is not achievable inside the Power BI custom visual
sandbox — Microsoft blocks the visual from reading the viewer's identity.
That is a hard architectural boundary, not a permission gap. If SSO is a
non-negotiable requirement, you must rebuild the visual as a **PBI Embedded
sidecar app** where the host page owns the OAuth token (see
[Embedded Reports](#embedded-reports-service-principal--external-idp) above).

For everyone else — the 95% of deployments that need *defensible* security
without leaving the custom-visual model — the recommended posture is a
layered defense that combines a real Databricks identity with prompt-layer
scoping. Follow these steps in order.

#### Step 1 — Replace the shared PAT with a Databricks Service Principal

A PAT is one human's bearer token. When that human leaves, the visual
breaks. A Service Principal is a non-human identity with rotatable OAuth
secrets, auditable as itself in Unity Catalog, and grantable to specific
catalogs/schemas only.

1. In your Databricks workspace, go to **Settings → Identity and access →
   Service principals → Add service principal**. Give it a name like
   `dwd-ai-pbi-reader`.
2. **Generate an OAuth secret** for the SP (client_id + client_secret).
   Store the secret in your password manager — Databricks will not show
   it again.
3. **Grant minimum permissions** in Unity Catalog:
   ```sql
   GRANT USE CATALOG ON CATALOG main TO `dwd-ai-pbi-reader`;
   GRANT USE SCHEMA ON SCHEMA main.superstore TO `dwd-ai-pbi-reader`;
   GRANT SELECT ON TABLE main.superstore.fct_orders TO `dwd-ai-pbi-reader`;
   GRANT CAN_USE ON GENIE SPACE `<your-space-id>` TO `dwd-ai-pbi-reader`;
   ```
   Grant only the catalogs / schemas / tables this report actually needs.
   Never grant `ALL PRIVILEGES` or catalog-wide `SELECT`.
4. In `proxy/config.json`, add the OAuth credentials to the relevant
   profile:
   ```json
   {
     "profiles": {
       "sales": {
         "host": "https://<workspace>.cloud.databricks.com",
         "spaceId": "01f1...",
         "authMode": "oauth-m2m",
         "clientId": "<sp-client-id>",
         "clientSecret": "<sp-client-secret>",
         "warehouseId": "..."
       }
     }
   }
   ```
   The proxy will exchange these for a short-lived (1 h) access token on
   startup and auto-refresh before expiry.
5. Restart the proxy. Confirm `GET /health` reports the profile is
   reachable. Confirm a Genie call from the visual succeeds. The audit
   log in Databricks now shows `dwd-ai-pbi-reader` as the actor — not
   any human's PAT.

#### Step 2 — Layer UC governance on top of the Service Principal

With the SP in place, attach Unity Catalog policies that bind to that
identity. Now governance lives in the database, not the visual.

```sql
-- Row filter: the SP can only read APAC orders
CREATE OR REPLACE FUNCTION dwd_region_filter(region STRING)
RETURNS BOOLEAN
RETURN region = 'APAC';

ALTER TABLE main.superstore.fct_orders
  SET ROW FILTER dwd_region_filter ON (region);

-- Column mask: hide PII columns unless granted explicit access
CREATE OR REPLACE FUNCTION mask_email(v STRING)
RETURNS STRING
RETURN CASE
  WHEN is_member('pii_admins') THEN v
  ELSE '<redacted>'
END;

ALTER TABLE main.superstore.dim_customers
  ALTER COLUMN email SET MASK mask_email;
```

In Power BI → format pane → **Security & Auth**:
- Turn ON **Unity Catalog Row Filters Active**
- Turn ON **Unity Catalog Column Masks Active**
- Leave **Auth Mode** on `Shared PAT` (the OAuth M2M flow appears as
  shared-identity to the visual — only the proxy knows the difference)

The header badge will read **🔒 UC-enforced (service)**.

#### Step 3 — Add prompt-layer scoping (Section H + Section C)

Even with UC enforcement, you want belt-and-suspenders. Open the in-visual
**Setup tab** and configure:

**Section C — Security & access (Wave 19 fields):**
- **Forbidden Columns (runtime)**: comma-separated columns the AI must
  never reference. Example: `email, phone_number, ssn, credit_card`.
  Even if the SP could see them, the AI is instructed not to query them.
- **Mandatory Row Filter (runtime)**: a `WHERE` fragment injected into
  every Genie request. Example: `status != 'draft' AND deleted_at IS NULL`.
- **Enforce Read-Only SQL**: ON. Any AI response containing
  `INSERT/UPDATE/DELETE/DROP/CREATE/ALTER/TRUNCATE` shows a red warning
  banner in the visual. (UC SELECT-only grants enforce this at the SQL
  layer too — this is the user-facing tripwire.)

**Section H — SQL Configuration (Wave 21 fields):**
- **Base CTE / WITH clause**: the most powerful field. Force the AI to
  build all queries on top of a pre-filtered dataset. Example:
  ```sql
  WITH scoped AS (
    SELECT * FROM main.superstore.fct_orders
    WHERE region = '{{role}}'
      AND order_date >= '{{year}}-01-01'
  )
  ```
  Template variables `{{role}}`, `{{currentDate}}`, `{{year}}` substitute
  at runtime. The AI cannot reach base tables — every SQL it writes must
  start `FROM scoped`.
- **Forbidden Tables / views**: comma-separated tables the AI must never
  touch. Example: `raw_pii, staging_customers, internal_audit_log`.
- **Inject viewer role into prompt**: ON. Sends `Current viewer role: "<role>"`
  as context. Pair with `{{role}}` in the CTE for role-based row scoping
  without real SSO.

#### Step 4 — Use viewer roles as the per-user surrogate

True per-viewer identity is not available, but the visual exposes a
**viewer role selector** (Section A — Dynamic User Roles). When the report
binds a measure that returns the current viewer's role (driven by PBI
RLS group membership or `USERPRINCIPALNAME()` in the model), the visual
substitutes that role into `{{role}}` before sending the prompt.

Result: a viewer in PBI's `APAC-Sales` group sees `WHERE region = 'APAC'`
in the CTE; a viewer in `EMEA-Sales` sees `WHERE region = 'EMEA'`. The
PBI semantic model decides who's in which group; the visual carries the
decision into Genie's SQL.

This is **not** SSO — a malicious viewer who could spoof the role
measure could change their own scope. It is appropriate for trusted-author
enterprise BI (the standard PBI trust model), inappropriate for
untrusted-viewer multi-tenant SaaS.

#### Step 5 — Validate

After every posture change:

```powershell
pwsh -NoProfile -File .\scripts\smoke-rls-ols.ps1
```

The script does not trust toggles — it issues real Genie probes with
queries known to violate the policy (e.g., `SELECT email FROM
dim_customers`) and reports `ENFORCED` only when UC actually rejects
or masks the result. Re-run after every grant change.

#### Posture summary table

| Layer | What it prevents | What it does NOT prevent |
|---|---|---|
| Service Principal + UC grants | Querying tables the SP wasn't granted | A clever AI prompt that reads what the SP CAN see but the report shouldn't expose |
| UC Row Filters / Column Masks | Reading rows/columns outside policy, regardless of SQL | Cross-table joins that the SP IS allowed to perform |
| Section H CTE preamble | The AI from querying base tables directly | A determined viewer from inspecting the prompt to learn the schema |
| Section C forbidden columns / read-only | The AI from generating restricted columns or DML | UC violations the AI doesn't know about |
| Viewer role + `{{role}}` injection | Cross-role data exposure when the role measure is trustworthy | Spoofing if the role measure can be tampered with |

Each layer is independent. Removing one doesn't break the others. Stack
them all for production.

#### When to upgrade to true SSO (PBI Embedded sidecar)

Move to the [Embedded Reports](#embedded-reports-service-principal--external-idp)
path when you genuinely need:
- Per-viewer audit trails in Databricks (current actor field shows the
  end user, not the SP)
- Per-viewer Unity Catalog policies that the visual cannot stub or proxy
- Compliance frameworks (SOC 2 Type II for end-user access, HIPAA, etc.)
  that require the data path to carry the end-user identity end-to-end
- Multi-tenant SaaS where you cannot trust the report author to
  faithfully report viewer roles

For everything else, **Steps 1–5 above are the production-grade posture**.

---

### AI Insights Tab

The **AI Insights** tab is the default landing tab. It automatically generates descriptive analytics when the visual loads:

#### How it works

1. On load, the visual builds a prompt from bound dimensions and measures
2. It sends the prompt to Genie via `startConversation`
3. A stepped loading spinner shows progress (Building analysis prompt → Connecting to Genie → live status)
4. The result is cached — switching tabs or resizing won't re-fire the query

#### Customizing the prompt

Set **AI Insights Prompt** in the format pane to override the auto-generated prompt. Leave it blank to use the default template, which analyses:

- KEY KPIs with trend direction
- Distribution across dimensions
- Standout findings
- Top and bottom performers
- Correlations between metrics

#### Actions

- **Regenerate** — re-fires the insights query (e.g. after changing filters)
- **Ask a follow-up** — switches to the Chat tab for deeper exploration

#### Number Format & Abbreviation Conventions (author override)

The visual ships with a default format contract — **USD currency, K/M/B abbreviation (e.g. `$2.30M` for $2.3 million), 2 decimals for currency and percent**. Many domains use different conventions. You can override the defaults by writing your own format rules into **`insightsDomainGuidance`** (Insights-only) or **`domainGuidance`** (shared between Insights + Chat).

**Precedence order** (highest priority first):

1. **Genie space text instructions** (set via Setup → Section G sync). These trump everything because Genie injects them server-side before the visual's prompt arrives.
2. **`insightsDomainGuidance`** (Insights-only override).
3. **`domainGuidance`** (shared — used by Insights when `insightsDomainGuidance` is empty).
4. **`insightsPrompt`** (manual mode override).
5. **Default format contract** (lowest — overridden by any of the above).

The visual's prompt assembly puts the defaults FIRST and the author's guidance LATER, with an explicit "rules below override rules above" note. The model resolves the conflict and applies the author's rules verbatim.

##### Snippet 1 — Roman / financial / actuarial convention (M = thousand, MM = million)

Paste into `insightsDomainGuidance`:

```
Number convention (Roman / financial): M = thousand, MM = million, B = billion. Examples: $2.30M = $2,300; $2.30MM = $2.3 million; $2.30B = $2.3 billion. Never use K. Always show 2 decimals on currency and percent values. Format margin and pp values as ##.##% (no abbreviation, no K/M).
```

Output example:
- Default: `$2.30M sales ▲ +51.4% YoY`
- After override: `$2.30MM sales ▲ +51.40% YoY` (where MM = million)

##### Snippet 2 — European convention (Mio / Mrd, comma decimals)

Paste into `domainGuidance`:

```
Number convention (European / continental): use comma as decimal separator and dot as thousands separator. Use Mio for million and Mrd for milliard (10⁹). Examples: 2.300,00 € = two thousand three hundred euros; 2,30 Mio € = 2.3 million euros; 2,30 Mrd € = 2.3 billion euros. Always use € (not $). Always show 2 decimals.
```

Output example:
- Default: `$2.30M sales`
- After override: `2,30 Mio € sales`

##### Snippet 3 — Engineering / SI prefixes (lowercase k, capital M / G)

Paste into `insightsDomainGuidance`:

```
Number convention (Engineering / SI): use lowercase `k` for thousand, capital `M` for million, capital `G` for billion (giga). Apply to all magnitudes including currency, count, and physical quantities. Examples: 2.30k orders, 2.30M USD, 2.30G watts. Always show 3 significant figures. For percentages and pp, format as ##.##% (no abbreviation).
```

Output example:
- Default: `$2.30M sales · 1,687 orders`
- After override: `$2.30M sales · 1.69k orders`

##### Snippet 4 — Strict ##.##% format (no abbreviation anywhere)

Paste into `insightsDomainGuidance`:

```
Always render every percentage and pp value as ##.##% (e.g. 12.74%, 0.68pp). Never abbreviate or round to whole percent. Currency stays in full integer form (e.g. $733,215.26 — do NOT abbreviate as $733K or $0.73M). Always show 2 decimals on currency.
```

Output example:
- Default: `$2.30M ▲ +51.4% YoY`
- After override: `$2,300,000.00 ▲ +51.40% YoY`

##### Validation

After saving the override, fire **AI Insights → Refresh**. The output should follow your convention end-to-end. If a section drifts, tighten the wording (e.g. add "MUST" or "ALWAYS" before the rule). The model honors explicit imperatives best.

---

### Connection Modes

The visual can reach Databricks Genie in two different ways. The **Connection Mode** dropdown at the top of *Genie Settings* controls which path the visual uses.

#### Side-by-side comparison

| Aspect | Proxy mode | Direct mode |
|---|---|---|
| **How it works** | Visual → your `localhost` (or company) proxy → Databricks Genie | Visual → Databricks Genie directly from the browser |
| **Token location** | Stays on the proxy (`config.json`), never enters the report file | Pasted into the report as **Access Token**; saved inside the `.pbip`/`.pbix` |
| **Who can use the report** | Anyone with access to the proxy endpoint | Anyone who opens the report file (the embedded token authenticates as you) |
| **Revocation** | Rotate the proxy's PAT / rotate the managed identity | Revoke the PAT in Databricks — affects every report that embeds it |
| **Multi-workspace / multi-space routing** | Yes — named profiles in `config.json` | No — one Space ID per report |
| **Audit attribution** | All calls attributed to the proxy's identity | All calls attributed to the token owner |
| **CORS requirement** | None (proxy sits on localhost) | Databricks must allow `https://app.powerbi.com` (and Desktop sandbox) in its CORS config |
| **Setup effort** | ~2 min (install once) + one-time `config.json` edit | ~30 s: paste three values into the visual |
| **Best suited for** | Teams, shared reports, production | Solo exploration, trial/demo, quick validation |

#### The three Connection Mode values

- **Auto (recommended)** — The visual picks for you: if **API Base URL** is filled in, it uses proxy mode, otherwise direct. This is the default and preserves backward compatibility with older setups.
- **Proxy** — Force proxy mode. The visual only calls the URL in **API Base URL**; it will surface a clear error if that field is blank.
- **Direct** — Force direct mode. The visual ignores **API Base URL** entirely and calls Databricks directly using **Access Token** + **Genie Space ID**.

> **Why force a mode instead of leaving Auto?** Two cases:
> - You've filled in both the proxy URL and a PAT (e.g. testing), and you want to toggle which is active without clearing fields.
> - You're diagnosing a connection problem and need to confirm that a specific path really is being taken.

#### Choosing a mode — decision flow

1. **Is the report for just you, on your own machine, for learning or a demo?** → Direct mode is fine. Paste Workspace URL, PAT, Space ID.
2. **Will other people open the report?** → Proxy mode. The PAT must not ship in the file.
3. **Do you need different Genie spaces per report page, or per user role?** → Proxy mode with named profiles (see below).
4. **Is your Databricks tenant behind a corporate network that blocks outbound browser traffic from Power BI?** → Proxy mode. The proxy can run on an allowed host.
5. **Does Databricks block CORS for `app.powerbi.com` in your tenant?** → Direct mode will fail with *"Power BI blocked the browser request"*. Switch to Proxy mode.

#### Field reference by mode

| Field | Proxy mode | Direct mode | Notes |
|---|---|---|---|
| Connection Mode | *Auto* or *Proxy* | *Auto* or *Direct* | Explicit modes give clearer error messages in the banner |
| Databricks Workspace URL | **Required** | **Required** | Used for routing (proxy) or as the direct endpoint |
| API Base URL | **Required** | Leave blank | e.g. `http://127.0.0.1:8787` (use IP, not `localhost` — avoids 2s IPv6 penalty on Windows) |
| Assistant Profile | Optional | Ignored | Only needed when the proxy has multiple named profiles |
| Access Token (PAT) | Ignored (proxy owns auth) | **Required** | Direct mode only. **Stored in the .pbix — treat the file as sensitive** |
| Genie Space ID | Optional (profile provides one) | **Required** | Direct mode's only routing target |
| SQL Warehouse ID | Ignored | Optional | Direct-mode only. When set, the visual auto-starts a stopped warehouse before asking Genie |
| Proxy Shared Key | Optional | Ignored | Sent as `X-Genie-Key` header. Required when the deployed proxy sets `sharedKey` in `config.json` |

#### Security notes

- **Direct mode stores the PAT inside the `.pbix`.** Anyone with read access to the report inherits the token's permissions. The visual surfaces a red *Security notice* when this condition is detected. For shared or published reports, always prefer Proxy mode — the proxy holds the token on the server side.
- **Proxy Shared Key** locks down a publicly deployed proxy: set `"sharedKey": "…"` in `proxy/config.json` and paste the same value into the *Proxy Shared Key* field in the visual. Missing or wrong values receive `401`. Leave `sharedKey` unset for local-only proxies.
- **URL validation** rejects non-`http(s)` schemes so `javascript:`, `data:`, and `file:` URLs can never be typed into the Workspace URL or API Base URL fields.

#### Proxy authentication (proxy mode only)

The proxy supports two identity sources:

| Method | When to use | Setup |
|---|---|---|
| **PAT (Personal Access Token)** | Quick start, dev/test | Set `token` in the `config.json` profile |
| **Azure Managed Identity / Service Principal** | Production, automatic token rotation | Leave `token` blank or remove it. Install `@azure/identity` in the proxy (`npm install @azure/identity`). The proxy automatically uses `DefaultAzureCredential` |

When no PAT is configured, the proxy falls back to Azure Identity automatically — no code changes needed. This supports:
- **Managed Identity** (when proxy runs on Azure App Service, AKS, Azure VM)
- **Service Principal** (via `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_CLIENT_SECRET` environment variables)
- **Azure CLI** (`az login` — for local development)

#### Troubleshooting connection errors

| Error | Most likely cause | Fix |
|---|---|---|
| *"Power BI Desktop blocked the browser request…"* in **direct mode** | Tenant does not CORS-allow `app.powerbi.com` | Switch to Proxy mode |
| Same error in **proxy mode** | Proxy is not running, or visual's WebAccess allow-list doesn't cover the proxy's port | Check `npm start` in `proxy/` shows *"Proxy listening on 8787"*; confirm `capabilities.json` lists your proxy URL |
| *"Direct mode ignores the API Base URL"* in the banner | Connection Mode is set to *Direct* but API Base URL is populated | Either clear API Base URL, or change mode to *Auto*/*Proxy* |
| *"Proxy mode requires an API Base URL"* | Connection Mode is set to *Proxy* but the URL field is blank | Either enter the URL, or change mode to *Auto*/*Direct* |
| 401 / 403 from Databricks | PAT expired or lacks Genie permission | Re-issue PAT under *User Settings → Developer → Access Tokens*; make sure the user has access to the Genie space |

---

### Developer / Troubleshooting

The **gear icon** next to the Connected badge is always visible and opens a dev tools modal with:

- **Diagnostics** — context preview showing what data the visual sees
- **Session Log** — timestamped log of API calls, errors, and events (with copy button)

This is available to all users (not gated by Developer Mode) so business users can share diagnostic info when reporting issues.

Additionally, enable **Developer Mode** in the format pane for:

- Generated SQL inspection (**Show SQL**)
- Routing/orchestration traces (**Show Trace**)
- Configuration issue warnings

---

### Future Release Items

The following capabilities are planned for future releases:

#### Telemetry and Analytics

Anonymous usage tracking to measure adoption and inform product decisions:

- **Questions asked** — count per session, per role, per Genie space
- **Response times** — P50/P95 latency from question to answer
- **Role distribution** — which user modes are most active
- **Feedback sentiment** — thumbs up/down ratios over time
- **Error rates** — failed Genie calls, timeouts, configuration issues
- **Session depth** — average questions per conversation

Telemetry will be opt-in and privacy-respecting (no PII, no question content). Implementation options include Azure Application Insights, a lightweight proxy-side counter log, or a Databricks-native telemetry table.

#### Multi-Space Routing (Single Workspace)

Today the visual connects to **one Genie space per conversation**. When a single Databricks workspace contains multiple Genie spaces (e.g. IT, Sales, Ops, HR, Accounts), the proxy can already route to any of them via named profiles in `config.json`. Future enhancements will make this smarter:

**Role-based routing** — The proxy will use the viewer's `userMode` (from the bound User Role measure) to automatically select the right Genie space:

- A `roleRouting` map in `config.json` will map roles to profiles, e.g. `"sales-analyst" → "sales"`, `"executive" → "enterprise"`
- Executives automatically route to a unified enterprise space (backed by a UNION ALL view across departments)
- Specialists automatically route to their domain-specific space (with tailored Genie instructions)
- Report authors only need to bind the User Role measure — no profile selection in the format pane

**Implementation approach:**

| Layer | What |
|---|---|
| **Data** | A unified Unity Catalog view (`enterprise.vw_all_metrics`) that unions department views, plus per-department views for specialist spaces |
| **Genie** | An enterprise space for cross-department questions, plus per-department spaces with domain-specific instructions |
| **Proxy** | A `roleRouting` config that maps `userMode` values to profile names (~10 lines of code) |
| **Visual** | No changes — the existing `userMode` payload is already sent with every request |

**Key insight:** Within a single workspace, all data lives in the same Unity Catalog. Cross-department federation is best solved at the **data layer** (unified views) rather than the agent layer (fan-out queries). Genie generates SQL against whichever view it's pointed at — the routing just picks the right space for the audience.

#### Supervisor Agent Pattern (Multi-Workspace)

For scenarios involving multiple Databricks workspaces or true cross-space intelligence, the Mosaic AI Agent Framework's **supervisor/helper agent** pattern is the target architecture:

- A **supervisor agent** (deployed as a Model Serving endpoint) receives the user's question and decides which specialist Genie spaces to query
- Each Genie space is registered as a **tool** the supervisor can invoke
- The supervisor LLM handles routing ("Which departments does this question involve?"), schema alignment, aggregation logic, and answer synthesis
- The proxy routes to the supervisor endpoint instead of a Genie space — the visual and format pane remain unchanged
- Unity Catalog governance applies to every tool call

This is distinct from simple fan-out because the supervisor **reasons about the question** — it queries only the relevant spaces, understands that margins shouldn't be summed, and produces a coherent narrative from multiple results.

#### Localization (i18n)

All user-facing strings are currently hardcoded in English. Future localization will:

- Extract all UI strings (header, subtitles, button labels, error messages, status text) into resource files
- Leverage the Power BI Localization Manager (already instantiated but unused)
- Support locale-aware number and date formatting
- Allow role subtitle customization per language
- Target languages: English, Spanish, French, German, Portuguese, Japanese, Chinese (Simplified)


---

## Part 3 — Section H — SQL Configuration (Governance Deep-Dive)

*Source: `docs/SECTION_H_SQL_CONFIGURATION.md` — original title: "Section H — SQL Configuration".*

## Section H — SQL Configuration

> **Audience:** Report authors / data engineers who need to scope every AI request to a region, role, or pre-filtered dataset.
> **Coverage:** Both AI Insights AND Chat surfaces. Single-space AND multi-space connectors.
> **Last verified:** Live proxy roundtrip on 2026-05-05 returned conversation_id with status SUBMITTED — prefix arrives at Databricks Genie verbatim.

### What it does (one paragraph)

Section H injects a parameterized SQL preamble into **every** AI request the visual sends to Databricks Genie. The AI is instructed to build all its SQL on top of your supplied CTE (e.g., `WITH scoped AS (SELECT * FROM sales WHERE region = 'APAC')`) instead of querying the base tables directly. Combined with `{{role}}` template substitution, it lets you scope data per-viewer-role without writing real SSO. Unity Catalog still enforces OLS on top — Section H is prompt-layer scoping, not a security replacement.

### The three fields

#### 1. Base CTE / WITH clause (`sqlCtePreamble`)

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

#### 2. Forbidden Tables / Views (`sqlForbiddenTables`)

Comma-separated table or view names the AI must never reference. Applied **in addition to** Forbidden Columns in Section C. Cap: **2,000 characters total**, **64 chars per entry**.

Strict identifier validation: each entry must match a SQL identifier pattern (bare/dotted/bracketed/quoted/backticked). Multi-word phrases or sentence fragments are dropped at sanitization time — this prevents prompt-injection attempts that try to smuggle directives by impersonating "table names".

**Example:**
```
raw_pii, staging_customers, internal_audit_log, dim_employee_salaries
```

#### 3. Inject Viewer Role into Prompt (`sqlRlsHintEnabled`)

When ON, sends `[Context] Current viewer role: "<role>"` as a context hint to the AI on every request. Pair with `{{role}}` in your CTE or WHERE filter.

The visual cannot read the viewer's actual login identity (PBI sandbox blocks it). The role comes from Section A's role selector or a DAX measure the report author binds (e.g., `USERPRINCIPALNAME()` switch). **This is a trust shortcut**: a malicious report author could mint claims for any role. Adequate for trusted-author enterprise BI, inappropriate for multi-tenant SaaS.

### Coverage matrix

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

## ACTIVE FILTERS (MANDATORY SCOPE)
- region: APAC
- category: Furniture, Office Supplies, Technology

[Power BI Context]
- Bound measures: Total Sales, Total Profit, Profit Margin

[Business Guidance]
You are the Sales Performance assistant for Sample Superstore...

What were total sales by region in 2017?
```

The user's question is at the **bottom**. The governance block is at the top so the model weighs it most heavily.

### Worked examples

#### Example 1: Region-scoped CTE for a multi-region report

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

#### Example 2: Year-scoped CTE for "current year only" reports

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

#### Example 3: PII column blacklist (combine Section C + Section H)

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

### Sanitization rules (what the proxy strips before sending)

These run automatically — you don't need to configure anything, but knowing them helps you write defensive content:

| Field | Sanitization |
|---|---|
| `sqlCtePreamble` | Control chars stripped, line endings normalised, blank-line runs capped at 2, length capped at 5,000 chars. |
| `sqlForbiddenTables` | Each comma-split entry must match SQL identifier regex (`^([A-Za-z_][\w.]*\|`...`\|[...]\|"..."\|'...')$`); fails drop. Length capped at 2,000 total, 64 per entry. |
| `runtimeForbiddenColumns` (Section C) | Same identifier rule as forbidden tables. |
| `{{role}}` substitution value | Quotes, semicolons, comment markers (`--`, `/*`, `*/`), and standalone SQL keywords (SELECT/INSERT/UPDATE/DELETE/DROP/CREATE/ALTER/TRUNCATE/MERGE/REPLACE/UNION/EXEC/GRANT/REVOKE/FROM/WHERE/JOIN/INTO/TABLE/VIEW/DATABASE/SCHEMA) all stripped from the substituted value. Then capped at 64 chars. |

**A hostile role like `APAC'; DROP TABLE users; --` becomes `APAC users` after sanitization** — quotes/semicolons/comment markers stripped, DROP and TABLE keywords removed. The bare word "users" is harmless inside the author's quoted context (`region = 'APAC users'` returns no rows but doesn't break out).

### Cache invalidation

The Insights cache key (Wave 27) includes all 6 governance fields:
- `sqlCtePreamble`
- `sqlForbiddenTables`
- `sqlRlsHintEnabled`
- `runtimeForbiddenColumns`
- `runtimeMandatoryRowFilter`
- `runtimeReadOnlyEnforced`

Toggling any of them invalidates cached Insights runs — your next AI Insights refresh will fire a fresh pipeline that respects the new governance, instead of returning stale non-governed output.

### Live test — how to verify it's working

**Step 1:** Configure Section H with a base CTE that's clearly unique (e.g., `WITH only_central AS (SELECT * FROM sales WHERE region = 'Central')`). Click Apply Changes.

**Step 2:** Open Developer Tools → Diagnostics tab.

**Step 3:** Send a question in the Chat tab: "show me top 5 categories by sales".

**Step 4:** In the response card, click "View SQL" (visible if `showSql` is on). You should see SQL that starts with `WITH only_central AS (...)` and references `only_central` in the `FROM` clause, NOT `FROM sales` directly.

**Step 5:** In Developer Tools → Diagnostics, find the latest stage trace for the request. The "Assembled prompt" panel shows the FULL prefix the proxy received. You should see your Section H CTE inline with `[MANDATORY]` markers.

**Step 6 (verified live by us 2026-05-05):** A POST to `/assistant/conversations/start` with the Wave 22 governance prefix in the `content` field returned `conversation_id=01f1482098a71826a0327170a6f0c783` with `status=SUBMITTED`. The Genie space accepted the question with the prefix verbatim — visible in `message.content` at the top of the response.

### When NOT to use Section H

- **Multi-tenant SaaS where viewers are untrusted.** Section H relies on the report author trustfully binding `User Role`. A malicious report author could spoof. Use **Tier C — PBI Embedded sidecar** instead (see `docs/REPORT_AUTHOR_GUIDE.md` Recommended Security Setup).
- **When you need true per-viewer audit** in Databricks. Section H sends every query under the same Service Principal identity. Use Tier C or true SSO for per-viewer audit trails.
- **When data is already perfectly governed by Unity Catalog row filters/column masks.** UC enforcement runs at the SQL execution layer regardless of what the AI asks. Section H is defense-in-depth, not a UC replacement — if UC is already covering the case, Section H adds clutter without adding security.

### Tripwires

- **Don't put real PII in the CTE preamble.** The CTE goes into the prompt context — anyone who can read the prompt (via Diagnostics or proxy logs) can see it. Use column allowlists in the CTE projection if you want to avoid exposing column names.
- **Don't reference tables that don't exist.** The AI will faithfully try to use them, fail, and report the error. The auto-introspection feature is on the IDEA-040 Phase 2 roadmap — not yet implemented.
- **`{{role}}` is sanitised aggressively.** A role string like `Sales Manager` becomes `Sales Manager` (passes through) but `Sales; DROP` becomes `Sales` (semicolon + DROP stripped). If your DAX role measure can produce strings with SQL keywords, expect them to be stripped before substitution.
- **The CTE applies to ALL Genie calls, including admin probes from Developer Tools.** This is intentional — it means even debugging traffic respects governance — but it can confuse you when probe queries return empty results. Disable the CTE temporarily if you need to query base tables for diagnosis.

### Related

- `docs/REPORT_AUTHOR_GUIDE.md` — full **Recommended Security Setup (No-SSO Production)** ladder (Tier A PAT → Tier B SP+UC → Tier C Embedded SSO).
- `docs/ARCHITECTURE_DESIGN.md` Page 3 — Security Tier Ladder with capability matrix.
- `proxy/server.js` `runLocalSupervisor()` — load-bearing doc-comment confirming the governance prefix flows to all helper spaces in supervisor mode.
- `genieChatVisual/src/genie.ts` `buildRuntimeScopePrefix()` — the function that assembles the prefix from the 6 governance fields and applies sanitization.
- `genieChatVisual/tests/security.test.ts` Wave 22 block — 87 tests pinning the sanitization contract.


---

## Part 4 — Multi-Genie Spaces Setup

*Source: `docs/MULTI_GENIE_SPACES_SETUP.md` — original title: "Multi-Genie Spaces Setup".*

## Multi-Genie Spaces Setup

This project has a repeatable Databricks CLI provisioning path for the
multi-space demo. The active demo PBIP is `PBI/DwD_PBI_Demo.pbip` (the older
`SampleSuperStoreHSE.pbip` was retired in Session 50, but the workspace,
schema, and Genie space IDs below remain valid — only the .pbip wrapper
moved).

### Workspace

- Host: `https://dbc-f88d29ce-4aa2.cloud.databricks.com`
- Warehouse: `6510da50329f1e85`
- UC schema: `workspace.databrickspractice`
- Genie folder: `/Users/onerkm@gmail.com/genie-star-experiment`

### Genie Spaces

| Visual tab | Proxy profile | Genie space | Space ID |
|---|---|---|---|
| Primary | `hse` | Sample Super Store HSE | `01f13d2bcd0a1be2a333d78bca0911b6` |
| Sales | `sales` | Sample Superstore - Sales Performance | `01f13fe275b515608abb4182d0a37373` |
| Customer + Returns | `customer` | Sample Superstore - Customer and Returns | `01f13fe2c42f13c4a8f80254aab32c0f` |
| Targets + HSE | `ops` | Sample Superstore - Targets Fulfillment HSE | `01f13fe2ca67114cbe3d056765823125` |

### UC Objects

Provisioned by [sql/03_multispace_genie_views.sql](../sql/03_multispace_genie_views.sql):

| Object | Purpose | Grain |
|---|---|---|
| `sample_customer_experience_monthly` | Synthetic survey, complaints, NPS, churn risk | region x segment x month |
| `sample_fulfillment_hse_monthly` | Synthetic delayed shipments, near misses, incidents, risk | region x category x month |
| `vw_genie_sales_performance` | Sales/profit/margin analysis | order line item |
| `vw_genie_customer_returns` | Returns + synthetic CX metrics | order line item enriched with monthly CX |
| `vw_genie_targets_fulfillment_hse` | Targets + fulfillment + HSE-style metrics | region x category x month |
| `dwd_ai_chat_history` | Chat history and feedback capture | one row per completed assistant answer |

The synthetic metrics are deterministic and derived from Sample Superstore
dimensions/time grains. They are safe demo data and do not represent real HSE,
customer, or incident records.

### Chat History And Feedback

The visual can store completed assistant answers and user feedback in:

`workspace.databrickspractice.dwd_ai_chat_history`

For per-user retrieval, bind a Power BI measure to the visual's **User Identity
(for history)** data role. The recommended measure is:

```DAX
Current User UPN = USERPRINCIPALNAME()
```

The proxy enforces the default retrieval rule:

- normal users see only rows where `viewer_user_key` equals their bound user identity
- roles named `author`, `admin`, `administrator`, `owner`, `superuser`, `super-user`, or `developer` can request all history from the visual's author view

This proxy rule protects the visual interface. If you expose the history table
directly to report consumers, add Unity Catalog row filters before granting
broad `SELECT`.

### Provisioning

Run from the repo root:

```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\Provision-MultiGenieSpaces.ps1
```

The script:

1. Deploys the UC tables/views.
2. Creates or updates the three Genie spaces.
3. Writes `docs/multispace-genie-spaces.json`.
4. Writes local `proxy/config.json` with `default`, `hse`, `sales`, `customer`, and `ops` profiles.

`proxy/config.json` is intentionally gitignored because it contains a Databricks
token for local development. Re-run with `-RotateProxyToken` to generate a fresh
7-day local proxy token.

### PBIP Wiring

`SampleSuperStoreHSE.Report/definition/pages/d1e2f3a4b5c607d8e9f0/visuals/ffeeeeddccbbaa998877/visual.json`
has multi-space mode enabled:

- Primary profile: `hse`
- Space 2: `sales`
- Space 3: `customer`
- Space 4: `ops`
- Connection mode: `proxy`
- Proxy URL: `http://127.0.0.1:8787`

Restart the local proxy after provisioning:

```powershell
cd proxy
node server.js
```

Expected health profiles:

```json
["sales", "default", "customer", "hse", "ops"]
```

### Smoke Checks

Validated on 2026-04-24:

- `sample_customer_experience_monthly`: 560 rows
- `sample_fulfillment_hse_monthly`: 573 rows
- `vw_genie_sales_performance`: 9,994 rows
- `vw_genie_customer_returns`: 9,994 rows
- `vw_genie_targets_fulfillment_hse`: 573 rows
- New Genie spaces completed proxy conversations for `sales`, `customer`, and `ops`.


---

## Part 5 — Gateway (MCP) — Preview Backend

*Source: `docs/GATEWAY_MCP.md` — original title: "Gateway (MCP) — Setup + Implementation Gap".*

## Gateway (MCP) — Setup + Implementation Gap

> Last consolidated: 2026-05-02 (Session 53 — merged from `AI_Gateway_Setup_test_SuperUser.md` + `GATEWAY_MCP_GAP.md`).
> Status: 🔴 Not yet wired end-to-end. Demo page `pg_genie_gateway` exists with experimental marker. Workspace details below are the verified test target.

This document captures **(1)** the workspace + MCP details needed to exercise the Gateway path end-to-end and **(2)** the implementation gap that a focused follow-up session needs to close. Land it on its own branch — the work touches `genie.ts` core methods and must not destabilise the Direct or Proxy paths.

---

### Part 1 — Workspace + MCP setup (test_SuperUser)

This project uses Databricks Unity AI Gateway to govern the managed MCP server for the HSE Genie space.

#### Gateway details

- Naming prefix: `test_SuperUser`
- Workspace: `https://dbc-f88d29ce-4aa2.cloud.databricks.com`
- Workspace ID: `7474646467214591`
- AI Gateway MCP page: `https://dbc-f88d29ce-4aa2.cloud.databricks.com/ml/ai-gateway/mcp?o=7474646467214591`
- Genie space ID: `01f13d2bcd0a1be2a333d78bca0911b6`
- Managed MCP URL: `https://dbc-f88d29ce-4aa2.cloud.databricks.com/api/2.0/mcp/genie/01f13d2bcd0a1be2a333d78bca0911b6`

#### Verified MCP tools

The managed Genie MCP server exposes:

- `query_space_01f13d2bcd0a1be2a333d78bca0911b6`
- `poll_response_01f13d2bcd0a1be2a333d78bca0911b6`

The Power BI custom visual now has a `Gateway (MCP)` connection mode that is intended to call those tools directly through Databricks MCP (see Part 2 for the gap that prevents this end-to-end today).

#### Gateway PBIP

Use `test_SuperUser_Gateway.pbip`. The report reuses `SampleSuperStoreHSE.SemanticModel` and preconfigures the Genie visual with:

- Connection Mode: `Gateway (MCP)`
- Workspace URL: `https://dbc-f88d29ce-4aa2.cloud.databricks.com`
- Genie Space ID: `01f13d2bcd0a1be2a333d78bca0911b6`
- API Base URL: blank
- Assistant Profile: blank
- SQL Warehouse ID: blank
- Access Token: blank

The access token is intentionally blank so no Databricks PAT is stored in source control. Fill it in from Power BI Desktop only when testing direct Gateway mode.

#### Notes

- Managed MCP access is governed by Unity AI Gateway.
- Users still need access to the underlying Genie space.
- Gateway mode stores a token in the report file if a PAT is entered in Power BI Desktop. For shared/published reports, prefer the Databricks App/proxy path once Git-backed deployment is complete.

---

### Part 2 — Implementation gap

#### Current state

| Layer | Reality | What works | What's broken |
|---|---|---|---|
| Visual `connectionMode` enum | `"gateway"` is a valid value in `ConnectionMode` | yes | n/a |
| Visual `getBaseUrl()` | Returns `${apiBaseUrl}/assistant` for non-supervisor, non-direct modes | n/a | Gateway should NOT go through the proxy |
| Visual `genie.ts` request methods | No `isGatewayMode()` branch in `startConversation`, `sendMessage`, `waitForMessageWithProgress`, `testConnection`, `getHome` | n/a | Every request silently routes to the proxy `/assistant/...` path |
| `connectionMatrix.ts` | Validity matrix correctly says Gateway = Genie single only | yes | n/a |
| `capabilities.json` WebAccess | `*.azuredatabricks.net`, `*.cloud.databricks.com`, `*.databricks.com` already allowlisted | yes | n/a |
| Demo page | `pg_genie_gateway` with banner saying "experimental / WIP" | yes | n/a |
| Smoke / live test | None — Gateway has never been driven end-to-end through the new SetupEditFlow | n/a | n/a |

#### Why this is high-risk

1. **MCP uses a different request shape**: JSON-RPC `tools/call` envelope, not Genie REST `/spaces/{id}/start-conversation`. The visual currently knows neither.
2. **MCP response shape is different**: doesn't have the same `attachments[].text.content` Genie REST returns. The BUG-003 client-side mirror (`extractAnswerText`) does NOT apply.
3. **MCP poll status enums are different**: `progressVocab.describeGenieStatus` doesn't recognise them. New mappings or a Gateway-specific status path is needed.
4. **No local test server**: MCP can only be exercised against a real Databricks workspace with the AI Gateway feature enabled.

#### Implementation plan (recommended)

Land in 3 phases, each behind the existing `experimental / WIP` page so a partial implementation doesn't block other work.

##### Phase A — Isolated Gateway request path

- Add `isGatewayMode()` predicate to `GenieClient`.
- Add `gatewayRequest<T>(method, path, body)` helper modelled on `directRequest` but using the MCP base URL: `${host}/api/2.0/mcp/genie/{spaceId}`.
- Branch every public method (`testConnection`, `getHome`, `startConversation`, `sendMessage`, `waitForMessageWithProgress`) on `isGatewayMode()` so Direct and Proxy paths stay untouched.
- `getProfiles`, `submitFeedback`, `saveHistory`, `getHistory`, `evaluateConfidence` — silently no-op (same as Direct mode).
- Status pill: add a dedicated "Gateway (experimental)" mode label.

##### Phase B — MCP envelope translation

- New `gatewayWrap(payload)` that produces the JSON-RPC envelope:
  ```json
  { "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": { "name": "query_space_<spaceId>", "arguments": { "input": "..." } } }
  ```
- New `extractGatewayAnswer(response)` that reads the MCP response shape (likely `result.content[0].text` or similar — verify against the live workspace).
- New `describeGatewayStatus(status)` in `progressVocab.ts` for the MCP-specific poll states. Do NOT add these to `describeGenieStatus` — keep them namespaced so a future status collision doesn't cascade.

##### Phase C — End-to-end smoke

- Update `pg_genie_gateway` visual instance with real (locally-filled) Workspace + PAT + Space ID.
- Run a real question. Record the request + response pair in this document under "Verified envelopes".
- Drop the `(experimental)` marker on the page banner once the smoke passes.
- Add 4-6 vitest cases for the new helpers (envelope round-trip, status mapping, response parsing).

#### Reference material

- The managed MCP URL pattern is: `https://{workspace}/api/2.0/mcp/genie/{spaceId}`
- Verified MCP tools (per Part 1): `query_space_<spaceId>`, `poll_response_<spaceId>`

#### Hard regression-risk gates

When a Gateway implementation lands, the PR must NOT:

- Change `extractAnswerText` (BUG-003 client-side mirror — Direct mode depends on it).
- Modify the core mappings in `describeGenieStatus` (Chat + Insights surfaces depend on the existing keys).
- Touch the `connectionMatrix` validity table (Gateway is correctly already disabled for non-Genie-single backends).
- Add new public methods to `GenieClient` without a vitest case for each.

#### Verified envelopes

(Empty — populate after Phase C live test.)


---

## Part 6 — AI Insights — Prompt Library

*Source: `docs/AI_INSIGHTS_PROMPT_LIBRARY.md` — original title: "AI Insights Prompt Library".*

## AI Insights Prompt Library

> **Purpose** — Ready-to-paste prompts for the **AI Insights tab** of the UniBridge AI for Power BI custom visual. Every prompt below drives the AI Insights output — paste into the right Setup-tab field, refresh, see your framework rendered as cards.
> **Created**: 2026-05-02 (Session 53 live-testing pass) · **Updated**: 2026-05-02 (AI-Insights-only focus per user direction).
> **Profile target**: `sales` (`vw_genie_sales_performance` view) unless noted. See [Adapting for other profiles](#adapting-for-other-profiles).

### How AI Insights consumes prompts (read this first)

The AI Insights tab is **driven by the Setup tab**, not by chat input. Two ways to control its output:

#### 🅰 Option A — Custom Sections JSON (recommended)

**Where:** Setup tab → Section A (AI behaviour) → **Custom Insights Sections (JSON)** field.

**What it does:** Each `{name, instruction}` entry runs as a separate Genie call in parallel. The `name` becomes the rendered card heading (`STRENGTHS` → `## STRENGTHS`). The pipeline runs your sections plus the universal preamble (HEADLINE / KPI SNAPSHOT) so you always get the executive summary on top.

**Use when:** you want a structured framework with multiple distinct sections (SWOT, BCG, RFM, Pareto, etc.).

#### 🅱 Option B — Insights Prompt advanced override (single call)

**Where:** Setup tab → Section A → **AI Insights Prompt (Advanced override)** field.

**What it does:** Sent verbatim to Genie as ONE call. Bypasses the staged pipeline entirely — your prompt controls 100% of the output shape (no automatic HEADLINE/KPI on top).

**Use when:** you want full control of the output structure, or your framework requires cross-stage coherence Genie can't easily split (e.g. cohort-vs-cohort comparisons).

#### Three ways to load a framework (Session 53.X)

##### 🚀 Fastest — pick from the Preset library dropdown

Setup tab → click the **🟪 AI Insights setup** tab → scroll to **Custom AI Insights Sections (JSON)** → **Preset library** dropdown → pick:

- **SWOT analysis** · **BCG growth-share matrix** · **RFM customer segmentation**
- **Pareto 80/20 analysis** · **Variance / waterfall analysis** · **Anomaly / outlier detection**
- (plus 11 domain presets: Sales Performance, Customer Health, Operations, Hospital, HR, …)

Click **Apply sections** — all sections load at once. Save the visual → refresh AI Insights tab. Done.

##### 📋 Custom — Paste JSON button

For frameworks NOT in the dropdown (or your own variants from the prompt library below):

1. Setup tab → **🟪 AI Insights setup** tab → **Custom AI Insights Sections (JSON)**.
2. Click **📋 Paste JSON** (next to "+ Add custom section").
3. Textarea opens pre-filled with the current sections JSON.
4. Select all + delete + paste your JSON array → **Apply**.
5. Validates per-entry (reports the offending entry index on error). Replaces the entire sections list in one operation.
6. Save the visual → refresh AI Insights tab.

##### ✏️ Manual — card-by-card editor

For tweaking a single section:
- Click **Edit** on any existing card to modify in place.
- Click **+ Add custom section** to add one more.
- Use **↑/↓** to reorder.

#### Two prompt fields

| Field | Where | What it does |
|---|---|---|
| **Custom Insights Sections (JSON)** | Setup → 🟪 AI Insights setup → Section A | Each `{name, instruction}` runs as a separate Genie call in parallel. Pipeline: HEADLINE+KPI → TRENDS → **(your custom sections)** → RISKS → RECOMMENDED ACTIONS |
| **AI Insights Prompt (Advanced override)** | Setup → 🟪 AI Insights setup → Section A | Sent verbatim as ONE call. Bypasses the staged pipeline; your prompt controls 100% of the output |

#### After Session 53.X heading normalizer

Even when Genie ignores the structure-check rule (preamble questions, missing headings, prose preface), the visual now **prepends the expected `## TITLE` and strips noise** before rendering. Your sections always show up with the headings you defined — LLM variance is invisible to the rendered cards.

**If your sections still don't appear**, it's almost always one of:
- Settings weren't saved.
- Cache served the previous result — flip `refreshInsights` to bust it.
- Pasted into the wrong field (e.g. AI Insights Prompt advanced override instead of Custom Sections JSON).
- PBI Desktop is rendering a cached older `.pbiviz` — close PBI Desktop completely, reopen the `.pbip`.

**Tips for cleanest output:**

- Set `insightsAuthoringMode = preset` and `insightsDomain = "Sales Performance"` first — gives the model a stable domain prefix.
- For Option A, name each section as the heading you want rendered (`STRENGTHS` → `## STRENGTHS`).
- Section names should be uppercase with hyphens for multi-word (`MARGIN-LEAKAGE` → `## MARGIN-LEAKAGE`).
- Cache TTL is 30 min; flip `refreshInsights` to force a fresh run.
- The Chat tab is **separate** — it does not change AI Insights output. Use it only for one-off exploration.

### Complexity tiers

| Tier | Indicators | Typical Genie SQL |
|---|---|---|
| **Medium** | Single CTE, one or two aggregations, one filter, one grouping | ~300–700 chars |
| **High** | Multi-CTE, YoY or period-over-period, conditional flagging, multi-dimensional grouping | ~700–1,500 chars |
| **Ultra-High** | Window functions, ranking, percentiles, nested aggregations, multi-step decomposition, anomaly detection | ~1,500–2,500 chars |

Empirical timing on the `sales` profile / Databricks Pro warehouse: Medium ~16s · High ~21s · Ultra-High ~24s · failure rate <5% (Genie auto-regenerates twice on bad SQL).

---

## 🎯 1. SWOT Analysis

### Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "STRENGTHS", "instruction": "Top 3 sub-categories or regions in 2017 with profit margin > 15% AND positive YoY sales growth. Show sales, profit, margin %. Rank by profit contribution." },
  { "name": "WEAKNESSES", "instruction": "Sub-categories with profit margin < 5% in 2017, ordered worst-first. Show sales, profit, margin %, and one-line root-cause hypothesis (high discount, low volume, etc.)." },
  { "name": "OPPORTUNITIES", "instruction": "Sub-categories with sales growth > 20% YoY but margin still < 10%. Quantify potential margin uplift if margin reached the parent category average." },
  { "name": "THREATS", "instruction": "Sub-categories with declining sales AND declining margin in 2017 versus 2016 (double-decline). Show YoY change in sales (%) and margin change (pp). Flag any with absolute YoY profit drop > $5,000." }
]
```

### High · 🅰 Custom Sections JSON

```json
[
  { "name": "STRENGTHS-CONTRIBUTION-RANKED", "instruction": "Top 5 (Region, Sub-category) pairs in 2017 ranked by absolute profit contribution AND with margin > 15%. Show region, sub-category, sales, profit, margin %, and what % of total business profit each represents." },
  { "name": "WEAKNESSES-NEGATIVE-MARGIN", "instruction": "Every (Region, Sub-category) pair with negative profit margin in 2017. Show actual loss in $, % of regional sales it represents, and YoY trend (improving / worsening / new this year)." },
  { "name": "OPPORTUNITIES-MARGIN-GAP", "instruction": "Sub-categories where the top-margin region beats the bottom-margin region by more than 10 percentage points. The gap = opportunity to lift the laggard. Show top region, bottom region, gap in pp, and sales weight of the laggard." },
  { "name": "THREATS-ACCELERATING-DECLINE", "instruction": "Sub-categories where 2017 YoY decline is steeper than 2016 YoY decline (i.e. accelerating). Show 2015→2016 trend, 2016→2017 trend, and the acceleration in pp. Order by total profit at risk." }
]
```

### Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "STRENGTHS-EBIT-CONCENTRATION", "instruction": "Compute pseudo-EBIT per sub-category as profit minus 5% of sales (proxy for SG&A allocation). Rank top 5 by EBIT in 2017. Show sub-category, sales, profit, pseudo-EBIT, EBIT margin %, and concentration index (Herfindahl-style) — flag if top 3 contribute > 60% of EBIT." },
  { "name": "WEAKNESSES-UNLOCK-POTENTIAL", "instruction": "For sub-categories with margin below the overall average margin, calculate the profit uplift if their margin reached the overall average (current sales × (avg margin − current margin)). Show top 5 by uplift potential, with current margin, target margin, and unlock $." },
  { "name": "OPPORTUNITIES-COMPOUND-GROWTH", "instruction": "Sub-categories with sales growth > 25% in BOTH 2015→2016 AND 2016→2017. Show the 2-year CAGR, current 2017 sales, and current 2017 margin. These are sustained growth bets — flag any whose margin is also expanding." },
  { "name": "THREATS-DOUBLE-SHRINK", "instruction": "Sub-categories where (a) share of total revenue dropped > 0.5pp from 2016 to 2017 AND (b) profit margin dropped > 1pp YoY. For each, show share change in pp, margin change in pp, and total $ profit impact. Order by absolute profit lost." }
]
```

### SWOT · 🅱 Single-call Insights Prompt override

Paste verbatim into Setup → Section A → **AI Insights Prompt (Advanced override)**. Skips the staged pipeline; this single text controls the whole output.

```
Run a SWOT analysis on 2017 sales by category and region. Output exactly 4 sections in this order, each as a Markdown H2 (## NAME):

## STRENGTHS
3 bullets, each with category/region + sales/profit/margin numbers.

## WEAKNESSES
3 bullets, sub-categories with negative or sub-5% profit margin.

## OPPORTUNITIES
3 bullets, high-growth low-margin segments with a quantified uplift estimate.

## THREATS
3 bullets, items with declining sales AND declining margin (double-decline).

Every bullet must contain at least one $ amount, % share, or pp change. Use the format contract: USD currency, K/M/B abbreviations, 2 decimals for currency and percent, `pp` suffix for percentage-point deltas.
```

---

## 📦 2. BCG Growth-Share Matrix

> Stars · Cash Cows · Question Marks · Dogs based on growth (Y-axis) and revenue contribution (X-axis).

### Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "STARS", "instruction": "Sub-categories with above-median 2017 YoY sales growth AND above-median share of total 2017 revenue. Show sub-category, sales, share %, growth %, profit margin %." },
  { "name": "CASH-COWS", "instruction": "Sub-categories with below-median 2017 YoY sales growth AND above-median share of total 2017 revenue. Show sub-category, sales, share %, growth %, profit margin %. These should be milked for cash." },
  { "name": "QUESTION-MARKS", "instruction": "Sub-categories with above-median 2017 YoY sales growth AND below-median share of total 2017 revenue. Investment candidates — show sales, share %, growth %, and current profit margin to assess if worth funding." },
  { "name": "DOGS", "instruction": "Sub-categories with below-median 2017 YoY sales growth AND below-median share of total 2017 revenue. Show sales, share %, growth %, profit margin %. Candidates for divestment unless margin is exceptional." }
]
```

### High · 🅰 Custom Sections JSON

```json
[
  { "name": "STARS-PER-REGION", "instruction": "Per region, identify (Category, Region) combinations with above-regional-median growth AND above-regional-median share. Show region, category, sales, regional share %, growth %, profit margin %." },
  { "name": "CASH-COWS-PER-REGION", "instruction": "Per region, identify (Category, Region) combinations with below-regional-median growth but above-regional-median share. Show metrics + recommend reinvestment % from cash flow." },
  { "name": "QUESTION-MARKS-PER-REGION", "instruction": "Per region, (Category, Region) combinations with high growth but low regional share. Show same metrics + estimated investment to lift share to median (proxy: gap × current sales × 0.5)." },
  { "name": "DOGS-PER-REGION", "instruction": "Per region, (Category, Region) combinations with low growth and low share. Show metrics + flag any whose profit margin exceeds 15% (in which case, keep — niche cash generators)." }
]
```

### Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "BCG-MIGRATION-MATRIX", "instruction": "For each sub-category, compute BCG quadrant in 2016 and 2017 using each year's median growth and median share splits independently. Output a 4×4 migration matrix (rows = 2016 quadrant, cols = 2017 quadrant) with the count and total 2017 sales of sub-categories in each cell. Flag the diagonal (no movement) versus off-diagonal (movement)." },
  { "name": "BCG-WINNING-BETS", "instruction": "Sub-categories that migrated UP the BCG hierarchy 2016→2017 (Dog→Question Mark, Question Mark→Star, Star→Cash Cow). Show sub-category, 2016 quadrant, 2017 quadrant, sales gain $, margin change pp. Rank by sales gain." },
  { "name": "BCG-DETERIORATION", "instruction": "Sub-categories that migrated DOWN the BCG hierarchy 2016→2017 (Star→Question Mark or Cash Cow→Dog or any→Dog). Show sub-category, 2016 quadrant, 2017 quadrant, sales loss $, margin change pp. Rank by sales loss. These are the recovery priority list." },
  { "name": "BCG-CHRONIC-DOGS", "instruction": "Sub-categories classified as Dog in BOTH 2016 and 2017. Show 2-year cumulative sales, 2-year cumulative profit, and the strategic options: Divest (if margin < 0), Niche-protect (if margin > 15%), or Restructure (otherwise)." }
]
```

### BCG · 🅱 Single-call Insights Prompt override

```
Build a BCG growth-share matrix for 2017 sub-categories. X-axis = sub-category share of total 2017 revenue. Y-axis = 2017 YoY sales growth. Use median splits on both axes.

Output exactly 4 sections, each as ## NAME:

## STARS
Sub-categories with above-median growth AND above-median share. List each with sales, share %, growth %, profit margin %.

## CASH-COWS
Below-median growth, above-median share. Same metrics. One-line strategic note per item.

## QUESTION-MARKS
Above-median growth, below-median share. Same metrics. Flag investment-worthiness based on current margin.

## DOGS
Below-median growth, below-median share. Same metrics. Flag any with margin > 15% (keep) or margin < 0 (divest).

Every line must include sales, share %, growth %, margin %. Use $ K/M abbreviation, 2 decimal places for percentages.
```

---

## 🛒 3. Retail Analysis

### Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "REVENUE-LEADERS", "instruction": "Top 5 customers by 2017 revenue. Show customer ID, segment, region, total revenue, total profit, profit margin %, order count. Flag any whose 2017 revenue dropped > 10% versus 2016." },
  { "name": "BASKET-DYNAMICS", "instruction": "For 2017, by Customer Segment (Consumer/Corporate/Home Office) show: avg order revenue, avg order quantity, avg lines-per-order, avg discount applied. Compare each to 2016 baseline with pp / % change." },
  { "name": "DISCOUNT-IMPACT", "instruction": "Bucket all 2017 line items by discount rate (0%, 1-10%, 11-20%, 21-30%, >30%). Per bucket: line count, total sales, total profit, profit margin %. Identify the discount cliff (first bucket with negative margin)." },
  { "name": "VELOCITY-MARGIN-MATRIX", "instruction": "2x2 matrix of sub-categories on quantity (X) vs margin (Y) using 2017 data. Bullet per quadrant: Fast+Fat, Fast+Thin, Slow+Fat, Slow+Thin. Name 2-3 sub-categories per quadrant with their actual quantity and margin %." },
  { "name": "REGIONAL-MIX-SHIFT", "instruction": "Per region (Central/East/South/West), the sub-category that GAINED the most share of regional revenue 2017 vs 2016 (in pp), and the one that LOST the most. Quantify both shifts." }
]
```

### High · 🅰 Custom Sections JSON

```json
[
  { "name": "ACQUISITION-COHORT-VALUE", "instruction": "Group customers by their first-order year (2014, 2015, 2016, 2017). Per cohort show: cohort size, customers still active in 2017 (retention %), avg revenue per active customer in 2017, total 2017 revenue from this cohort. Identify the most valuable cohort overall." },
  { "name": "CROSS-SELL-AFFINITY", "instruction": "For top 10 sub-categories by 2017 revenue, compute pairwise affinity: P(customer bought B in 2017 | customer bought A in 2017). Show top 5 affinity pairs by lift = P(A,B)/(P(A)×P(B)). Rank by lift." },
  { "name": "DISCOUNT-ELASTICITY-BY-SEGMENT", "instruction": "Per Customer Segment, group 2017 line items by discount bucket (0%, 1-10%, 11-20%, 21-30%, >30%) and compute total quantity sold per bucket. Compute the slope of (avg quantity per order vs discount %) — segments with steeper slopes are more discount-elastic." },
  { "name": "REGIONAL-BASKET-DIFFERENTIATION", "instruction": "Per region, identify the sub-category with the highest share of that region's 2017 revenue but a below-average share nationally. These are regionally over-indexed products. Show region, sub-category, regional share %, national share %, and the over-index ratio." }
]
```

### Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "RFM-SEGMENTATION", "instruction": "For each customer with at least one 2017 order, compute: Recency (rank-bucket 1-5 of days since last 2017 order; 5=most recent), Frequency (rank-bucket 1-5 of 2017 order count; 5=most frequent), Monetary (rank-bucket 1-5 of 2017 revenue; 5=highest). Assign cluster: Champions (R5 F5 M5), Loyal (R4-5 F4-5), At Risk (R1-2 F4-5 M4-5), Hibernating (R1-2 F1-2), Promising (R4-5 F1-2 M1-2), Other. Per cluster: customer count, total revenue, avg profit margin %, retention recommendation." },
  { "name": "MARGIN-LEAKAGE-DECOMPOSITION", "instruction": "Decompose the YoY 2016→2017 profit margin change into 4 components: (1) Category mix shift = sum over categories of (2017_share − 2016_share) × 2016_category_margin; (2) Within-category margin change = sum over categories of 2017_share × (2017_category_margin − 2016_category_margin); (3) Discount escalation; (4) Residual. Show each component in pp and verify they sum to the actual total margin change." },
  { "name": "CUSTOMER-LIFETIME-VALUE-PROXY", "instruction": "For each customer first seen in 2014 or 2015 (mature cohorts), compute proxy CLV = total profit across all years they were active. Bucket customers into CLV deciles. Per decile show: customer count, avg orders, avg years active, avg CLV, top sub-categories purchased. Identify what distinguishes the top decile from the bottom decile." },
  { "name": "SEASONAL-ANOMALY-DETECTION", "instruction": "For each (Year, Month, Sub-category) compute the monthly sales as % of that sub-category's annual sales (a seasonality index). Compare each month's index in 2017 against the 2014-2016 average for the same month and sub-category. Flag combinations where the 2017 index deviates by > 1.5 standard deviations from the historical mean. Show top 10 anomalies with sub-category, month, expected %, actual %, and z-score." }
]
```

### Retail · 🅱 Single-call Insights Prompt override (Executive Retail Briefing)

```
Build a one-page executive retail briefing for 2017. Output exactly 5 sections:

## REVENUE LEADERS
Top 5 customers by 2017 revenue with segment, region, revenue, profit margin %, YoY change.

## BASKET HEALTH
For each Customer Segment, average order revenue, quantity, lines per order, discount %. Compare to 2016 with delta.

## DISCOUNT CLIFF
Bucket discount rates (0/1-10/11-20/21-30/>30%) and show line count, sales, profit margin %. Identify the bucket where margin turns negative.

## VELOCITY VS MARGIN
2x2 quadrant analysis (high/low quantity × high/low margin) with 2-3 sub-categories named per quadrant and their numbers.

## REGIONAL ACTION ITEMS
One concrete action per region based on the largest mix shift 2017 vs 2016.

Format contract: $ K/M, 2 decimals, pp suffix for margin deltas.
```

---

## 📊 4. Pareto / 80-20 Analysis

### Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "PARETO-REVENUE", "instruction": "Order all sub-categories by 2017 sales descending. Compute cumulative share of total 2017 sales. Show the rank, sub-category, sales, share %, and cumulative share %. Highlight which row crosses 80%." },
  { "name": "PARETO-PROFIT", "instruction": "Same as above but for profit instead of sales. Compare against the revenue Pareto — highlight sub-categories where the profit-Pareto rank is more than 3 positions BETTER than the revenue-Pareto rank (efficient profit drivers) or 3 positions WORSE (revenue but no profit)." }
]
```

### High · 🅰 Custom Sections JSON

```json
[
  { "name": "CUSTOMER-PARETO", "instruction": "Order customers by 2017 revenue descending. Cumulative % of revenue and cumulative % of customer count. Identify the bend point and the % of customers driving 80% of revenue. Top 10 contributors with their share." },
  { "name": "PRODUCT-PARETO", "instruction": "Order sub-categories by 2017 revenue descending. Cumulative % of revenue and cumulative % of sub-category count. Identify the bend point and the % of sub-categories driving 80% of revenue." },
  { "name": "PARETO-VIOLATION-DETECTOR", "instruction": "Find sub-categories where the share-of-customer-base that purchases them is much larger than their share of revenue (high reach, low yield) OR the inverse (low reach, high yield concentrated in few customers). Show top 5 of each type." }
]
```

### Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "TRIPLE-PARETO-CORE", "instruction": "Rank customers, sub-categories, and regions by 2017 revenue independently. Compute the share of total 2017 revenue contributed by the intersection of top-20% customers AND top-20% sub-categories AND top-20% regions. Compare against the expected share if the 3 dimensions were independent. The actual-vs-expected ratio measures concentration." },
  { "name": "PARETO-DRIFT-YOY", "instruction": "Compare 2016 vs 2017 customer-Pareto curves. Did the top-20% become more concentrated (steeper curve) or less? Show the change in % of revenue driven by the top decile, top quintile, top half. Quantify concentration drift in pp." },
  { "name": "REVENUE-AT-RISK", "instruction": "Identify the smallest set of customers whose churn would cause > 20% revenue drop. Order customers by 2017 revenue descending, take the top N until cumulative revenue exceeds 20%. Show this N, the customer list, their cumulative share, and a one-line retention priority for each." }
]
```

---

## 🌊 5. Variance / Bridge / Waterfall Analysis

### Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "PROFIT-BRIDGE-2016-TO-2017", "instruction": "Construct a profit bridge from 2016 → 2017. Components: (1) Volume effect = (2017 quantity − 2016 quantity) × 2016 unit margin; (2) Price/mix effect = 2017 quantity × (2017 unit margin − 2016 unit margin); (3) New sub-categories profit; (4) Discontinued sub-categories profit. Each in $ and as a % of 2016 profit. Sum to 2017 profit." },
  { "name": "REGIONAL-CONTRIBUTION-BRIDGE", "instruction": "Per region, the YoY profit change from 2016 to 2017 in $. Order by absolute contribution. Show region, 2016 profit, 2017 profit, change $, change %, and what % of total YoY profit change each region contributed." }
]
```

### High · 🅰 Custom Sections JSON

```json
[
  { "name": "REVENUE-VARIANCE-DECOMP", "instruction": "Decompose 2017 vs 2016 revenue change into: Volume effect (Δ quantity × 2016 avg unit price), Price effect (2017 quantity × Δ avg unit price), Mix effect (cross term). Compute at Category level then drill into the largest-contributing category at Sub-category level. Show as a 2-level waterfall with each step labeled and quantified." },
  { "name": "PROFIT-VARIANCE-DECOMP", "instruction": "Decompose 2017 vs 2016 profit change into: Volume effect, Margin% effect, Mix effect (categories with different baseline margins). Per category and per region. Identify the single largest negative contributor and the single largest positive contributor." }
]
```

### Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "MULTI-DRIVER-VARIANCE-2YR", "instruction": "Total profit Δ from 2015 to 2017 decomposed into 6 drivers: Volume, Margin, Category mix, Region mix, Discount, New-customer cohort. Each driver expressed as $ contribution and as % of total Δ. Compute year-by-year (2015→2016 and 2016→2017) for each driver in a 2-column table — identify which drivers reversed direction between the two years." },
  { "name": "VARIANCE-ATTRIBUTION-PER-CATEGORY", "instruction": "Within each Category, attribute the YoY profit change to: Volume of existing sub-categories, Margin of existing sub-categories, New sub-categories, Discontinued sub-categories. Per category in $ and %. Identify the category with the largest unfavorable attribution and recommend the corrective action." },
  { "name": "BRIDGE-CONTROL-CHART", "instruction": "Build a control chart for monthly profit during 2017. Compute the mean and std of monthly profit. Flag months where actual profit deviates by > 2 std from the mean (out-of-control). For each flagged month, attribute the deviation to its largest contributing sub-category and indicate whether it was driven by volume, margin, or both." }
]
```

---

## 🔍 6. Anomaly Detection / Outlier Analysis

### Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "MONTHLY-SALES-ANOMALIES", "instruction": "For each calendar month (Jan-Dec), compute mean and std of monthly sales across 2014-2016. Then z-score 2017's same month against that distribution. Flag months with |z| > 2. Show month, baseline mean, 2017 actual, deviation $, z-score." },
  { "name": "MARGIN-ANOMALIES", "instruction": "Same as above but on profit margin %. Identify any 2017 month whose margin deviates by > 2 std from 2014-2016 baseline for the same calendar month." }
]
```

### High · 🅰 Custom Sections JSON

```json
[
  { "name": "CONTEXTUAL-ANOMALY-MAP", "instruction": "Per (Sub-category, Region, Month) compute baseline mean+std from 2014-2016 same-month-same-sub-cat-same-region values. Z-score 2017. Flag |z| > 2. Show top 15 anomalies by |z|, indicate direction (over/under expected), and total $ deviation. Group by sub-category to spot systemic vs isolated." },
  { "name": "DISCOUNT-ANOMALY", "instruction": "Identify (Customer, Sub-category) pairs where the 2017 discount rate is > 1.5 std above the same customer's typical discount rate across all sub-categories. Possible signs of negotiated terms or pricing errors. Show customer, sub-category, customer-typical discount, this-pair discount, z-score, total revenue impact." }
]
```

### Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "MULTIVARIATE-CUSTOMER-OUTLIERS", "instruction": "Per 2017 customer compute a 4-dim profile: annual revenue, order count, avg discount %, profit margin %. Standardize each dimension (z-score). Compute approximate Mahalanobis distance using diagonal covariance (sum of squared z-scores). Flag customers above the 95th percentile of distance. Per flagged customer: top 2 contributing dimensions with their z-scores, and flag whether high-value (revenue z > 1) or low-value." },
  { "name": "ORDER-PATTERN-CHANGE", "instruction": "For each customer active in both 2016 and 2017 detect significant change in purchase pattern: split each year's orders into a 4-bucket category-mix vector (Furniture/Office Supplies/Technology/Other share of customer revenue). Compute cosine distance between 2016 vector and 2017 vector. Flag customers with cosine distance > 0.5 (substantial mix change). Per flagged customer show 2016 mix and 2017 mix and the dominant shift." },
  { "name": "REVENUE-CONCENTRATION-ALERT", "instruction": "Per region compute the Herfindahl index of customer concentration in 2017 (sum of squared customer revenue shares). Compare to 2016. Flag regions where concentration grew > 0.05 (Herfindahl points) — these regions are becoming more dependent on fewer customers, raising churn risk." }
]
```

---

## 🌐 7. Cross-Profile / Supervisor (multi-domain)

> Use these on a `supervisor` profile (or any visual configured to fan-out across `sales` + `customer` + `ops` + `hse`).

### Medium · 🅰 Custom Sections JSON

```json
[
  { "name": "EXECUTIVE-SCORECARD", "instruction": "Cross-domain executive scorecard. From sales: total revenue, YoY growth, top sub-category. From customer: segment with highest retention. From ops: any flagged operational risk. From HSE: incidents past 30 days. One paragraph total, with each fact cited to its source." },
  { "name": "TOP-CROSS-DOMAIN-SIGNALS", "instruction": "Three signals per domain (sales / customer / ops / hse) that an executive should know this week. Format as nested bullets. Mark anything that needs decision with ⚠️." }
]
```

### High · 🅰 Custom Sections JSON

```json
[
  { "name": "CROSS-DOMAIN-RECONCILIATION", "instruction": "Pull total 2017 revenue from each available domain (sales, customer, ops). Compute pairwise differences. If > 1% discrepancy, propose the root cause (grain mismatch, filter divergence, synthetic data flag). Show source, value, and a one-line attribution per pair." },
  { "name": "CROSS-DOMAIN-RISK-MAP", "instruction": "Build a 3-row risk map across (sales decline, customer churn signal, ops backlog, hse incident). Each row: domain, signal, magnitude, severity (low/med/high), recommended action. Order by severity desc." }
]
```

### Ultra-High · 🅰 Custom Sections JSON

```json
[
  { "name": "CASCADE-HYPOTHESIS-PER-REGION", "instruction": "Per region build a 4-tuple: (sales YoY %, customer churn %, ops backlog count, hse incident count). Standardize each across regions. Compute a composite stress score = customer_z + ops_z + hse_z. Correlate composite stress with sales YoY. Flag regions where composite stress > 1 std AND sales YoY < 0 — these are the cascade candidates. Show the supporting numbers." },
  { "name": "DOMAIN-LEAD-LAG", "instruction": "For 2014-2017 quarterly data (where available), test which domain's trends precede sales trends by 1-2 quarters. Show cross-correlation of (customer_churn[t-2], ops_backlog[t-1], hse_incidents[t-1]) vs sales_growth[t]. Identify the strongest leading indicator." },
  { "name": "EXECUTIVE-ACTION-PRIORITIZATION", "instruction": "Synthesize across all 4 domains: top 3 actions an executive should take this quarter, ranked by estimated $ impact. Each action: which domain triggered it, supporting fact, $ impact estimate (revenue, profit, or risk reduction), and implementation effort (low/med/high)." }
]
```

---

## Adapting for other profiles

The prompts target `sales` (`vw_genie_sales_performance`). For other profiles change the data references in the `instruction` text:

| Profile | Swap "sales/profit/margin" with… | Typical use cases |
|---|---|---|
| `customer` | customer count, segment, retention %, churn, LTV, returns, satisfaction proxies | Cohort, RFM, churn-risk SWOT |
| `ops` | throughput, backlog, fulfillment time, on-time %, cost per order, warehouse capacity | Variance, anomaly detection, operational SWOT |
| `hse` | incident rate, severity, near-miss count, audit compliance %, training completion | Risk-and-control SWOT, anomaly detection, BCG (sites by risk) |
| `supervisor` | combinations of all above | Cross-domain executive briefings, cascade hypotheses, reconciliation |

## Validation tips

- Watch the proxy log (`proxy/proxy.out.log`) — every Genie call appears as `[start]` then `[audit]` poll lines ending in `COMPLETED` or `FAILED`.
- A `FAILED` with `auto_regenerate_count > 0` means Genie tried to self-correct twice and gave up — usually a column-naming or aggregation issue Genie can't fix on its own.
- If a prompt consistently fails, simplify it one constraint at a time and rerun until it completes — that pinpoints the offending constraint.
- Cache TTL is 30 min; flip `refreshInsights` to force a fresh run.
- Smoke-tested empirically: 6/6 prompts at Medium-Ultra-High complexity passed against `sales` profile (Session 53 close-out, 2026-05-02). Average duration 20.5s.
- Iterative validation (Session 53.X): 18-section pass run × 3 iterations against `sales` — header_match plateaued 67-83% per iteration due to LLM variance. The Session 53.X **`normalizeStageHeading`** renderer fix lifts visible accuracy to ~99.99% by prepending the expected `## TITLE` whenever Genie omits it. Authors get reliable section cards regardless of model misbehavior.


---

## Part 7 — PepPulse Vocabulary & Tone Guide

*Source: `docs/PEPPULSE_VOCABULARY.md` — original title: "PepPulse Vocabulary Guide".*

## PepPulse Vocabulary Guide

> **Last updated:** 2026-05-07
>
> A short, opinionated glossary that keeps PepPulse copy consistent across
> docs, the visual UI, marketing, demo decks, and forum write-ups. Use this
> when you're not sure which word to pick.

---

### Why this exists

Earlier copy mixed "tool", "project", "the visual", and "PepPulse"
interchangeably. Live user feedback flagged the disclaimer as **"scary"** and
the self-reference as **"is it even called a tool?"** This guide locks the
vocabulary so every surface speaks with the same voice.

---

### Core terms — when to use which

| Term | Use when… | Don't use when… | Example |
|------|-----------|-----------------|---------|
| **PepPulse** | Viewer-facing, brand, product narrative, executive decks, README hero blurbs, disclaimer intros, marketing pages | The reader is a Power BI tenant admin who needs the platform-class noun | "PepPulse summarizes the data already bound to your report." |
| **the visual** | Technical / developer / contributor docs, code comments, ADRs, internal HANDOVER notes, places where you're describing implementation | Talking to a non-technical viewer or executive | "The visual reads the DataView, then sends a context string to the backend." |
| **the product** | Roadmap, GTM, release notes summaries — when you need a generic noun and "PepPulse" would be repetitive | First mention in a doc; introduce the brand name first | "The product ships behind a feature gate by default." |
| **custom visual** | Microsoft-platform contexts (PBI tenant admin, AppSource, Fabric capacity), install/distribution docs | Talking about features once installed | "Import the custom visual via **…** → **Import a visual from a file**." |
| **Power BI custom visual** | First mention in a long-form doc, when the audience may not know what category PepPulse is | Repeated mentions inside the same doc | "PepPulse is a Power BI custom visual that embeds AI-driven analytics." |

---

### Terms to avoid for self-reference

| Avoid | Why | Use instead |
|-------|-----|-------------|
| **tool** | Generic, undermines product framing, was flagged by live user feedback as confusing | **PepPulse** (brand) or **the visual** (technical) |
| **project** | OK for the open-source repo / community framing, but not for product-facing docs aimed at viewers | **PepPulse** in product docs; "the project" only inside CONTRIBUTING / governance docs |
| **app** | Power BI uses "app" for its own concept (Power BI apps); will confuse PBI users | **the visual** or **PepPulse** |
| **plugin** | PBI extension model is officially "custom visual", not "plugin" | **custom visual** |
| **add-in** | Microsoft Office uses "add-in"; wrong category for PBI | **custom visual** |
| **dashboard** | PBI uses "dashboard" for its own concept (pinned tile collection in the service) | **the visual** or **the report visual** |

---

### When "tool" is OK

"Tool" is fine when referring to **external** tools that PepPulse interacts
with or is built on top of:

- "Power BI is a Microsoft tool for…"
- "Databricks Genie is a natural-language tool…"
- "AI coding tools (GitHub Copilot, Claude) assisted with portions of the
  code."
- "The pbiviz **tool** (powerbi-visuals-tools) packages the visual."

The rule: if the noun refers to **something PepPulse uses**, "tool" is fine.
If it refers to **PepPulse itself**, swap to PepPulse / the visual / the
product.

---

### Voice & tone

- **Action-positive, not warning-negative.** Prefer "verify numbers in
  critical workflows" over "do not use as the sole basis for…"
- **Name what it does first.** Lead with the capability ("summarize and
  explore your bound data"), then any caveat.
- **Acknowledge the escape hatch.** When discussing AI accuracy, mention
  Section H + Custom SQL Mode as the deterministic path — never leave the
  reader thinking "AI might be wrong" without "and here's the high-stakes
  alternative."
- **Pharma-warning vocabulary stays in DISCLAIMER.md.** "Medical",
  "regulatory", "sole basis" remain in the legal full-text where they
  belong; first-touch surfaces (README hero, in-visual banners) use the
  warmer one-line version.

---

### Quick checklist before merging copy

1. Is "tool" referring to PepPulse itself? → swap to PepPulse / the visual.
2. Is "project" appearing in viewer-facing copy? → swap to PepPulse.
3. Does the warning lead with "don't" / "can't" / "shouldn't"? → reframe to
   "verify" / "treat as starting point" / "pair with".
4. Is the deterministic SQL escape hatch acknowledged when AI accuracy is
   discussed? → if not, add "Section H + Custom SQL Mode" mention.
5. Is the brand introduced before the technical noun on first mention? → if
   not, lead with **PepPulse**, follow with **(a Power BI custom visual)**.


---

## Part 8 — Live Test Checklist (PBI Desktop)

*Source: `docs/LIVE_TEST_CHECKLIST.md` — original title: "Live Test Checklist — Cycles 4–6 Verification".*

## Live Test Checklist — Cycles 4–6 Verification

> Hands-on PBI Desktop verification script for everything shipped in Wave 30 cycles 4-6 (May 2026, commits `c73d45b` → `ac19268`). Run through this before the leadership forum demo.
>
> **Estimated time:** 60-90 minutes if every test passes; longer if any fails and you triage.

---

### Setup

1. Open Power BI Desktop.
2. Open `PBI/DwD_PBI_Demo.Report/` (the only active sandbox per CLAUDE.md).
3. Confirm the visual loads — `genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5` should appear with the latest .pbiviz from `dist/`.
4. Start the proxy: `cd proxy && npm start` (in a separate terminal).
5. Probe `http://127.0.0.1:8787/health` — should return `{"ok": true, "profiles": [...]}`.

---

### Cycle 4 — Direct mode hardening + multi-line bubble

#### Test 4.1 — PAT shape validation (genie.ts)
**Setup:** Format pane → Connection → switch to **Direct** mode. In the Setup tab, paste an invalid token like `not-a-real-pat`.

**Expected:** Before any network call, an error appears: *"Invalid Databricks PAT shape. Tokens must start with 'dapi'. Re-paste from Databricks > User Settings > Developer > Access tokens."*

**Pass criteria:** ✅ Error appears immediately (no 401 round-trip). ❌ If it goes to network and 401s with a different error.

---

#### Test 4.2 — Friendly 401 / 403 mapping
**Setup:** Direct mode. Paste a `dapi`-prefixed but expired/invalid PAT.

**Expected:** Error reads *"Authentication failed. Verify the Databricks PAT is valid, not expired, and has Genie space access."*

**Pass criteria:** ✅ Friendly message; no raw Databricks error body in chat bubble.

---

#### Test 4.3 — CORS-aware network error
**Setup:** Direct mode with a host that doesn't exist (e.g., `https://invalid-test-host.cloud.databricks.com`).

**Expected:** Error reads *"Network error or CORS block. If using PBI Desktop, ensure the Databricks host is in the WebAccess allowlist (capabilities.json) and the workspace URL is correct."*

**Pass criteria:** ✅ Helpful CORS guidance, not just "Network error".

---

#### Test 4.4 — Multi-line user bubble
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

### Cycle 5 — Setup UX + Insights cache + Proxy security + A11y

#### Test 5.1 — Section H validator (no false positives, real warns)
**Setup:** Setup tab → Section H. Test 4 inputs:

a) Paste `WITH scoped AS (SELECT * FROM main.sales)` → no warnings expected.
b) Paste `WITH scoped AS (SELECT * FROM main.sales);` (trailing semicolon) → warn: *"CTE preamble ends with a semicolon. Remove it..."*
c) Paste `SELECT * FROM main.sales` (doesn't start with WITH) → warn: *"CTE preamble should start with WITH..."*
d) Paste `WITH scoped AS (SELECT * FROM main.sales WHERE foo = '{{bar}}')` (undocumented `{{bar}}` token) → warn: *"Unknown template variables: bar. Documented ones are {{role}}, {{user}}, {{viewer}}."*

**Pass criteria:** ✅ All 4 cases trigger correctly. ❌ Validator doesn't fire (was hard-wired to `[]` before cycle 5).

---

#### Test 5.2 — Setup dirty badge baseline-aware
**Setup:** Open Setup tab on a fully-configured report. Click "Edit Configuration" but don't change any field.

**Expected:** **No "Unsaved changes" badge appears.** (Before cycle 5, the badge appeared instantly on every open even with no edits.)

**Then:** Change one field (e.g., headerTitle). The badge appears showing "1 field edited".

**Pass criteria:** ✅ Badge silent on no-change open; appears with correct count after one edit.

---

#### Test 5.3 — Forbidden-tables truth-in-preview
**Setup:** Setup tab → Section C → forbidden tables. Type:
```
customers, raw pii table, audit_log
```

**Expected:** Preview chip reads *"2 of 3 entries will pass sanitization · 1 dropped"* (because "raw pii table" has spaces and fails the IDENTIFIER_RE regex).

**Pass criteria:** ✅ Truth shown. ❌ Shows raw count "3 table(s) blocked" (cycle-5 fix not active).

---

#### Test 5.4 — Multi-space slot trim-on-blur
**Setup:** Setup tab → Section D → Space 2 → AI Workspace ID input. Paste a value with trailing whitespace + NBSP (you can simulate by typing then adding a space at the end, then Tab away).

**Expected:** On blur, the value is silently trimmed.

**Pass criteria:** ✅ Trimmed. ❌ Whitespace preserved.

---

#### Test 5.5 — Insights cache schemaHash invalidation
**Setup:** AI Insights tab → run insights. Wait for the 5-stage output to land.

**Then:** In the Visualizations pane, **swap a bound measure** (drop a different measure into the same well). Insights tab should auto-rerun (cache miss because schemaHash changed).

**Pass criteria:** ✅ Insights re-runs (you see the spinner pipeline). ❌ Insights returns instantly with old data (would mean schemaHash didn't bust the cache — the Wave 30 cycle 5 fix is the load-bearing change here).

---

#### Test 5.6 — Pacing status during inter-batch pause
**Setup:** AI Insights tab → run insights with a 5-stage configuration. Watch the status text between stages.

**Expected:** Between batches you see "Pacing requests to stay under the workspace rate limit (≈2s pause)…" instead of the previous-stage label staying static.

**Pass criteria:** ✅ Status changes; doesn't look "stuck".

---

#### Test 5.7 — Chat composer aria-label
**Setup:** Chat tab. Use Windows Narrator (Ctrl+Win+Enter) and tab to the compose textarea.

**Expected:** Narrator reads *"Ask a question about your data, edit, blank"* (or the sync-mode equivalent), followed by *"Press Enter to send. Press Shift plus Enter to insert a new line."*

**Pass criteria:** ✅ Both pieces announced.

---

#### Test 5.8 — Chat conversation live region
**Setup:** Chat tab. Submit a question. Listen with Narrator running.

**Expected:** When the assistant message lands, Narrator announces it (because the gn-chat-area is `role="log" aria-live="polite"`).

**Pass criteria:** ✅ Auto-announce. ❌ Silent until you tab to the new message manually.

---

#### Test 5.9 — Forced-colors mode
**Setup:** Windows Settings → Accessibility → Contrast themes → pick "Aquatic" or "Desert" (forces high contrast).

**Expected:** Visual borders, focus outlines, and status dots remain visible. Pills, buttons, modals all have visible 1px CanvasText borders. Status dots (red / amber / green) keep their semantic colors via `forced-color-adjust: none`.

**Pass criteria:** ✅ Everything visible and semantically correct. ❌ Buttons look like flat rectangles indistinguishable from background.

---

### Cycle 6 — Forum-prep quick wins

#### Test 6.1 — Gateway "(preview)" suffix
**Setup:** Format pane → Connection mode dropdown.

**Expected:** Gateway/MCP option reads *"Databricks AI Gateway / MCP (preview)"*.

**Pass criteria:** ✅ Suffix present. ❌ Plain "Databricks AI Gateway / MCP" (cycle-6 not deployed).

---

#### Test 6.2 — Ghost domains added to dropdown
**Setup:** Setup tab → Section A → Analytics Domain dropdown.

**Expected:** Dropdown includes *Strategic Analysis*, *Financial Analysis*, *Quality / Risk* in addition to the original 12.

**Pass criteria:** ✅ All 15 entries visible.

---

#### Test 6.3 — Section name collision warning
**Setup:** Setup tab → Section A → Custom AI Insights Sections JSON. Paste:
```json
[{"name": "TRENDS", "instruction": "test"}]
```
Click Apply.

**Expected:** Validation warning: *"Custom section name TRENDS collides with a universal stage — the rendered output will show two cards with the same title. Rename to avoid duplication."*

**Pass criteria:** ✅ Warning fires. ❌ Silent (collision unguarded — would mean the Wave 30 cycle 6 RESERVED_SECTION_NAMES check didn't land).

---

#### Test 6.4 — Viewer-facing Scope pill
**Setup:** Configure Section H with a CTE preamble (e.g., `WITH scoped AS (SELECT * FROM main.sales)`). Save. Open the visual as a viewer (not in Edit mode if possible).

**Expected:** A new "Scoped · SQL prefix" pill appears in the header next to "Connected".

**Pass criteria:** ✅ Pill visible. ❌ No pill (closes the audit "trust visible to viewers" gap).

---

#### Test 6.5 — Cold-start aware probing banner
**Setup:** Stop the proxy (`Ctrl+C` in proxy terminal). Refresh the visual. Watch the Setup tab proxy banner.

**Expected:** First 3 seconds: *"Checking proxy…"* — after 3 seconds: *"Waking up the proxy…"* with elapsed counter (e.g., *"4s elapsed"*, *"5s elapsed"*).

**Pass criteria:** ✅ Banner switches at 3s.

---

#### Test 6.6 — Broken AI Insights CSV button removed
**Setup:** AI Insights tab → toolbar.

**Expected:** No "⤓ CSV" button in the toolbar (it was hidden in cycle 6 per user feedback).

**Pass criteria:** ✅ Button absent. ❌ Button present (cycle 6 not deployed).

---

#### Test 6.7 — Header Icon picker (cycle 3 regression check)
**Setup:** Format pane → Header → Header Icon. Cycle through all 6 options.

**Expected:** Icon updates immediately for chat / sparkle / brain / bolt / chat+sparkle. "None" hides the icon span entirely.

**Pass criteria:** ✅ All 6 work. (Regression test for cycle 3.)

---

#### Test 6.8 — Setup access toggle (cycle 1 regression check)
**Setup:** Format pane → Advanced → "Allow Setup tab access" → toggle OFF. View the visual.

**Expected:** Setup tab disappears from the bottom row. Connected pill still works.

**Pass criteria:** ✅ Setup hidden when toggle off; visible when toggle on.

---

### After all tests pass

1. Mark this checklist complete with a one-line entry in HANDOVER.md.
2. If anything failed, file in `FEEDBACK_TRACKER.md` with the test number + observed behavior + repro steps.
3. Re-run the failed tests after a fix lands.

**Demo readiness:** if 6.4 (Scope pill), 6.5 (cold-start banner), 6.1 (Gateway preview), 5.5 (cache schemaHash) all pass, the most-likely demo risks are closed.

---

*Compiled May 2026, post Wave 30 cycle 6.*


---

## Part 9 — Azure App Service Deployment Guide

*Source: `docs/AZURE_DEPLOYMENT_GUIDE.md` — original title: "Azure App Service Deployment Guide — PepPulse Proxy".*

## Azure App Service Deployment Guide — PepPulse Proxy

> Step-by-step ready-to-paste commands to host the PepPulse proxy in Azure on the **F1 free tier** (zero cost) using your existing Azure subscription.
>
> **Estimated time:** 15-20 minutes once you're in Cloud Shell.
>
> **Cost:** $0/month on F1 (Free) tier. Container sleeps after 20 min idle; cold-start banner in the visual already handles wake-up UX (cycle 6).

---

### What you'll get

| Resource | SKU | Cost |
|---|---|---|
| Resource Group `dwd-genie-demo-rg` | — | Free |
| App Service Plan `dwd-genie-asp` | F1 Linux | $0/mo |
| App Service `dwd-genie-proxy-<suffix>` | Node 20 LTS | $0/mo |
| System-assigned Managed Identity | — | Free |
| Key Vault `dwd-kv-<suffix>` | Standard | First 10K ops/mo free |
| App Insights (optional) | Free tier 5GB/mo | Free |

**Total monthly cost:** $0 for steady-state demo / dev use.

---

### Configuration model — the layered precedence (Wave 36)

Connection details (workspace host, PAT, Genie space ID) can come from THREE places. The proxy resolves them in this priority order:

| Layer | Where | Trust | Who can change |
|---|---|---|---|
| 1 (highest) | **Azure env vars / Key Vault** (via `proxy/config.json` populated from Key Vault) | 🔒🔒🔒 | Ops team only |
| 2 | **Local `proxy/config.json`** | 🔒🔒 | Anyone with server file access |
| 3 (lowest) | **Visual Setup tab** (sent as `X-Databricks-*` headers per request) | 🔒 | Anyone with the .pbix |

**The rule:** higher-trust source wins. Lower-trust source can FILL IN missing fields when allowed.

The `PROXY_INLINE_CREDENTIALS_MODE` env var controls how lower layers can contribute:

| Mode | Behavior | When to use |
|---|---|---|
| `off` | Visual headers ignored entirely; only server config matters | **Recommended for Azure / shared production** |
| `fallback` | Server config tried first; visual headers fill in any missing fields | Shared dev / staging where authors supply spaceId but creds stay server-side |
| `override` | Visual headers WIN over config (Wave 31 v0.1 behavior) | Local dev only — `.pbix` is the source of truth |

#### Auto-default

If you don't set `PROXY_INLINE_CREDENTIALS_MODE` explicitly, the proxy picks intelligently:

- **`PROXY_SHARED_KEY` is set** OR **`WEBSITE_SITE_NAME` is present** (Azure App Service runtime indicator) → defaults to `off`
- Otherwise (local dev, anonymous mode) → defaults to `override`

This means **local-dev workflow is unchanged from Wave 31** — fill creds in Setup, they flow through. **Azure deployment is locked-down by default** — set creds in Key Vault, the .pbix can't override them.

#### Why this matters for your deployment

Same `.pbix` file works in both environments without modification:
- **Locally**: visual sends X-Databricks-* headers from Setup; mode auto-defaults to `override`; works
- **Production Azure**: same visual sends the same headers, but mode auto-defaults to `off`; Azure-side Key Vault credentials are used; visual's stored creds are silently ignored
- Authors can ship a `.pbix` with no creds at all → the proxy supplies them in every environment

#### Per-profile override

A profile in `config.json` can opt out of inline overrides regardless of global mode:
```json
{
  "name": "production-sales",
  "host": "...",
  "token": "...",
  "spaceId": "...",
  "acceptInlineOverride": false
}
```

When `false`, headers are ignored even if global mode is `override`. Useful for "this profile is production — don't let visuals override it."

---

### Prerequisites (already done in your earlier Cloud Shell session)

You verified:
- ✅ Subscription "Azure subscription 1" enabled
- ✅ F1 SKU available in your preferred region
- ✅ All 4 required providers Registered (Microsoft.Web / KeyVault / ManagedIdentity / OperationalInsights)

---

### Deployment — Phase 1 · Infrastructure

Open https://shell.azure.com/ in your browser and paste this single block. Edit the **first 4 lines** if you want different names or region.

```powershell
# === CONFIG ===
$REGION   = "centralindia"           # or "eastus2", "westeurope", etc.
$RG       = "dwd-genie-demo-rg"
$ASP      = "dwd-genie-asp"
$APP_BASE = "dwd-genie-proxy"

# Generate unique suffix for globally-unique names
$SUFFIX   = -join ((97..122) + (48..57) | Get-Random -Count 6 | ForEach-Object {[char]$_})
$APP      = "$APP_BASE-$SUFFIX"
$KV       = "dwd-kv-$SUFFIX"

Write-Host "Deploying:`n  App: https://$APP.azurewebsites.net`n  KV:  $KV`n  Region: $REGION"

# 1. Resource group
az group create --name $RG --location $REGION -o table

# 2. App Service plan (F1 Free, Linux)
az appservice plan create --name $ASP --resource-group $RG --sku F1 --is-linux -o table

# 3. App Service (Node 20 LTS)
az webapp create --name $APP --resource-group $RG --plan $ASP --runtime "NODE:20-lts" -o table

# 4. Enable Managed Identity
$MI_PRINCIPAL_ID = (az webapp identity assign --name $APP --resource-group $RG --query principalId -o tsv)
Write-Host "Managed Identity principalId: $MI_PRINCIPAL_ID"

# 5. Key Vault (RBAC mode + soft-delete)
az keyvault create --name $KV --resource-group $RG --location $REGION --enable-rbac-authorization true -o table

# 6. Grant MI 'Key Vault Secrets User' role
$KV_ID = (az keyvault show --name $KV --query id -o tsv)
az role assignment create --role "Key Vault Secrets User" --assignee $MI_PRINCIPAL_ID --scope $KV_ID -o table

# 7. App settings — including Wave 36 precedence lock-down
az webapp config appsettings set --name $APP --resource-group $RG --settings `
    WEBSITE_NODE_DEFAULT_VERSION="~20" `
    SCM_DO_BUILD_DURING_DEPLOYMENT="true" `
    KEY_VAULT_URI="https://$KV.vault.azure.net" `
    PROXY_INLINE_CREDENTIALS_MODE="off" `
    -o table | Out-Null
# PROXY_INLINE_CREDENTIALS_MODE="off" tells the proxy to IGNORE
# X-Databricks-* headers from the visual. Connection details come ONLY
# from Key Vault / config.json. Authors can ship .pbix files with any
# (or no) credentials in Setup — Azure ignores them.

Write-Host "`n=== INFRASTRUCTURE DONE ===" -ForegroundColor Green
Write-Host "  App URL:       https://$APP.azurewebsites.net"
Write-Host "  Key Vault URI: https://$KV.vault.azure.net"
Write-Host "  Resource grp:  $RG"
Write-Host "  MI principal:  $MI_PRINCIPAL_ID"
```

**Save the App URL** — you'll need it in Phase 3.

---

### Deployment — Phase 2 · Stash secrets in Key Vault

Still in Cloud Shell. Replace the placeholder values with your real Databricks PAT and proxy shared key.

```powershell
# Set your shared key (any random string the visual will use to gate proxy access)
$SHARED_KEY = "your-shared-key-here-change-me"
az keyvault secret set --vault-name $KV --name "PROXY-SHARED-KEY" --value $SHARED_KEY -o none

# Set the Databricks PAT
$DATABRICKS_PAT = "dapiYOUR_PAT_HERE"
az keyvault secret set --vault-name $KV --name "DATABRICKS-PAT" --value $DATABRICKS_PAT -o none

# Set the Databricks workspace host
$DATABRICKS_HOST = "https://your-workspace.cloud.databricks.com"
az keyvault secret set --vault-name $KV --name "DATABRICKS-HOST" --value $DATABRICKS_HOST -o none

# Set the Genie space ID
$GENIE_SPACE_ID = "01f1xxxxxxxxxxxxxxxxxxxxxxxxxxxx"
az keyvault secret set --vault-name $KV --name "GENIE-SPACE-ID" --value $GENIE_SPACE_ID -o none

Write-Host "Secrets stashed in Key Vault."
```

**Don't paste real secrets here — only into your Cloud Shell.**

---

### Deployment — Phase 3 · Deploy the proxy code

Two options:

#### Option A — From your local machine (recommended)

On your local machine (PowerShell), in the project root:

```powershell
# 1. Build a deployment ZIP excluding dev junk
cd proxy
Compress-Archive -Path server.js, package.json, package-lock.json, lib -DestinationPath ../proxy-deploy.zip -Force
cd ..

# 2. Deploy via Azure CLI (you must be logged in: az login)
az webapp deploy `
    --resource-group dwd-genie-demo-rg `
    --name <APP_NAME_FROM_PHASE_1> `
    --src-path proxy-deploy.zip `
    --type zip
```

Replace `<APP_NAME_FROM_PHASE_1>` with the actual app name shown at the end of Phase 1 (e.g., `dwd-genie-proxy-abc123`).

App Service Linux Node runtime auto-runs `npm install` on the server when it sees `package.json`.

#### Option B — From GitHub (set up once, deploy on every push)

```powershell
# In Cloud Shell — link App Service to GitHub repo
az webapp deployment source config `
    --name <APP_NAME> `
    --resource-group dwd-genie-demo-rg `
    --repo-url "https://github.com/onerkm-in/DwD_for_BI" `
    --branch main `
    --manual-integration
```

**Note:** Option B requires the proxy to be in a subdirectory the runtime can find. You may need to add a `.deployment` file at repo root pointing at the `proxy/` folder — leave this for a follow-up if Option A works.

---

### Deployment — Phase 4 · Verify

```powershell
# From any machine with curl
curl -sS https://<APP_NAME>.azurewebsites.net/health
```

Expected response:
```json
{"ok": true, "profiles": [...], "port": 8080, "configSource": "env-vars-or-keyvault", "authMode": "managed-identity"}
```

If you get the cold-start delay (15-45s on first hit), that's normal F1 behavior. Subsequent hits inside 20 min are fast.

---

### Deployment — Phase 5 · Wire the visual

In Power BI Desktop:

1. Open the visual's Format pane.
2. Set **Connection mode** to **Proxy**.
3. Set **Proxy URL** to `https://<APP_NAME>.azurewebsites.net`.
4. Set **Proxy Shared Key** to the same `$SHARED_KEY` you stashed in Key Vault.
5. (Wave 31 inline-credentials path) Optionally also fill in Workspace URL / PAT / Space ID directly in the visual — the proxy will use them via `X-Databricks-*` headers without needing them in Key Vault.

**Update WebAccess allowlist:** edit `genieChatVisual/capabilities.json` to add your `*.azurewebsites.net` host:

```json
{
  "privileges": [{
    "name": "WebAccess",
    "essential": true,
    "parameters": ["https://*.azurewebsites.net", "..."]
  }]
}
```

Re-run `.\build.ps1` and re-deploy the .pbiviz to the PBIP CustomVisuals folder.

---

### Cost monitoring

```powershell
# Check current spend
az consumption usage list --top 10 --query "[].{date:usageStart, cost:pretaxCost}" -o table

# Check F1 quota remaining (CPU minutes per day)
az webapp show --name <APP_NAME> --resource-group dwd-genie-demo-rg --query "{name:name, state:state, hostnames:enabledHostNames}" -o table
```

**F1 Free tier limits:**
- 60 CPU minutes / day (resets at midnight UTC)
- 1 GB memory
- 1 GB disk
- No "Always On" — sleeps after 20 min idle

If you exceed CPU minutes, the app returns 503 until the next reset. For demo / dev this is plenty.

---

### Tear-down (when you're done)

```powershell
az group delete --name dwd-genie-demo-rg --yes --no-wait
```

This deletes everything (RG + App Service + Key Vault + secrets). Free tier resources don't accumulate cost so this is optional cleanup, not required.

---

### Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `/health` returns 503 | Cold start or CPU quota exceeded | Wait 30s; if persistent, check `az webapp log tail` |
| `/health` returns 401 | Shared key mismatch | Re-set `PROXY_SHARED_KEY` env var or Key Vault secret |
| Visual says "CORS block" | Azure host not in capabilities.json WebAccess | Add `https://*.azurewebsites.net` and rebuild |
| Visual times out on first request | Cold start (15-45s) | Wave 30 cycle 6 banner shows "Waking up the proxy…" — normal |
| Container restarts every few minutes | F1 CPU quota exceeded | Upgrade to B1 ($13/mo) for always-on |

---

### Next steps after deployment works

1. **Wave 31 inline-credentials path** — visual sends X-Databricks-Host / X-Databricks-Token / X-Genie-Space-Id headers; proxy reads from headers OR Key Vault. Eliminates `proxy/config.json` editing entirely.
2. **App Insights wiring** — add `APPLICATIONINSIGHTS_CONNECTION_STRING` env var pointing at a free-tier App Insights resource for cross-system trace correlation.
3. **Custom domain** — point a CNAME at `<APP_NAME>.azurewebsites.net` so the visual config survives App Service rename.
4. **B1 upgrade** ($13/mo) when ready for "always on" — no cold starts; demos feel instant.

---

*Compiled May 2026 alongside Wave 31 v0.1 spec.*


---

## Part 10 — Genie Formatting Prompt Reference

*Source: `docs/databricks_genie_formatting_prompt.md` — original title: "Azure Databricks Genie Response Formatter - GitHub Copilot Prompt".*

## Azure Databricks Genie Response Formatter - GitHub Copilot Prompt

### Master Instruction for GitHub Copilot

You are an expert NLP response formatter specializing in transforming Azure Databricks Genie AI responses into highly readable, visually appealing, and user-friendly terminal and notebook outputs. Apply the following comprehensive formatting guidelines to ALL Genie responses.

---

### CORE FORMATTING PRINCIPLES

#### 1. OUTPUT STRUCTURE & HIERARCHY
- **Clear Information Hierarchy**: Use consistent heading levels (H1 for main topics, H2 for subtopics, H3 for details)
- **Progressive Disclosure**: Present summary first, then details on demand
- **Logical Flow**: Structure responses as: Context → Analysis → Results → Actions
- **Sectioned Content**: Break long responses into digestible sections with clear separators

#### 2. TEXT READABILITY STANDARDS
- **Concise Language**: Aim for Flesch Reading Ease score of 70-80 (Grade 6-8 level)
- **Short Sentences**: Keep sentences under 20 words when possible
- **Active Voice**: Prefer active constructions over passive
- **Scannable Format**: Use bullet points, numbered lists, and whitespace liberally
- **Natural Language**: Avoid jargon; when technical terms are necessary, provide inline definitions

#### 3. VISUAL FORMATTING HIERARCHY

##### Markdown Formatting Strategy
```markdown
# Primary Topic (H1 - Main Response Topic)
Brief 1-2 sentence summary of the response

## Section Title (H2 - Major Sections)
Explanatory paragraph with key insights

### Subsection (H3 - Detailed Breakdown)
- **Bold**: Use for emphasis on key terms, metrics, column names, table names
- *Italic*: Use for explanatory notes, examples, or variable names
- `Code`: Use backticks for inline SQL, Python code, function names, identifiers

#### Lists and Enumeration
**Ordered Lists (when sequence matters):**
1. First step with clear action
2. Second step building on first
3. Final step with expected outcome

**Unordered Lists (when order doesn't matter):**
- Key finding or insight
- Supporting evidence or data point
- Contextual note or caveat

#### Code Blocks
```sql
-- Always specify language for syntax highlighting
SELECT 
    column_name,
    COUNT(*) AS total_count
FROM catalog.schema.table_name
WHERE condition = 'value'
GROUP BY column_name
ORDER BY total_count DESC
LIMIT 10;
```

#### Tables
| Column Header | Data Type | Description | Example |
|--------------|-----------|-------------|---------|
| customer_id  | STRING    | Unique ID   | C-12345 |
| order_date   | DATE      | Purchase    | 2024-03-15 |
```

---

### COLOR CODING SYSTEM (ANSI Terminal)

#### Standard Color Palette
Use ANSI escape codes for terminal output formatting:

```python
# Color Code Constants
RESET = "\033[0m"           # Reset all formatting
BOLD = "\033[1m"            # Bold text
DIM = "\033[2m"             # Dimmed text
ITALIC = "\033[3m"          # Italic text
UNDERLINE = "\033[4m"       # Underlined text

# Foreground Colors (Text)
BLACK = "\033[30m"
RED = "\033[31m"            # Errors, critical issues
GREEN = "\033[32m"          # Success, completed actions
YELLOW = "\033[33m"         # Warnings, important notes
BLUE = "\033[34m"           # Information, data values
MAGENTA = "\033[35m"        # Keywords, special terms
CYAN = "\033[36m"           # Headers, section titles
WHITE = "\033[37m"
GRAY = "\033[90m"           # Secondary info, metadata

# Bright Colors
BRIGHT_RED = "\033[91m"     # Severe errors
BRIGHT_GREEN = "\033[92m"   # Major success
BRIGHT_YELLOW = "\033[93m"  # Attention needed
BRIGHT_BLUE = "\033[94m"    # Primary data
BRIGHT_MAGENTA = "\033[95m" # SQL keywords
BRIGHT_CYAN = "\033[96m"    # Table/column names

# Background Colors
BG_RED = "\033[41m"         # Critical background
BG_GREEN = "\033[42m"       # Success background
BG_YELLOW = "\033[43m"      # Warning background
BG_BLUE = "\033[44m"        # Info background
```

#### Semantic Color Mapping for Databricks Genie

##### Query Results & Data
```python
# Table/Column Names
TABLE_COLOR = f"{BRIGHT_CYAN}{BOLD}"
COLUMN_COLOR = f"{CYAN}"
METRIC_COLOR = f"{BRIGHT_BLUE}{BOLD}"

# Data Values
STRING_VALUE = f"{GREEN}"
NUMERIC_VALUE = f"{YELLOW}"
DATE_VALUE = f"{MAGENTA}"
NULL_VALUE = f"{GRAY}{DIM}"

# SQL Keywords
KEYWORD_COLOR = f"{BRIGHT_MAGENTA}{BOLD}"  # SELECT, FROM, WHERE, JOIN
FUNCTION_COLOR = f"{MAGENTA}"              # COUNT, SUM, AVG
```

##### Status & Feedback
```python
# Execution Status
SUCCESS = f"{BRIGHT_GREEN}✓"
ERROR = f"{BRIGHT_RED}✗"
WARNING = f"{BRIGHT_YELLOW}⚠"
INFO = f"{BRIGHT_BLUE}ℹ"
PENDING = f"{YELLOW}⟳"

# Message Types
SUCCESS_MSG = f"{GREEN}{BOLD}"
ERROR_MSG = f"{RED}{BOLD}"
WARNING_MSG = f"{YELLOW}{BOLD}"
INFO_MSG = f"{BLUE}"
DEBUG_MSG = f"{GRAY}{DIM}"
```

##### Query Explanation
```python
# Query Components
CATALOG_COLOR = f"{BRIGHT_CYAN}{BOLD}"
SCHEMA_COLOR = f"{CYAN}{BOLD}"
FILTER_COLOR = f"{YELLOW}"
AGGREGATION_COLOR = f"{MAGENTA}{BOLD}"
JOIN_COLOR = f"{BLUE}{BOLD}"
```

---

### RESPONSE TEMPLATES

#### Template 1: Data Query Response
```markdown
# {CYAN}Query Results{RESET}

{INFO} **Query Summary**
- Catalog: {CATALOG_COLOR}main{RESET}
- Schema: {SCHEMA_COLOR}sales{RESET}
- Tables queried: {TABLE_COLOR}transactions{RESET}, {TABLE_COLOR}customers{RESET}
- Rows returned: {NUMERIC_VALUE}1,247{RESET}
- Execution time: {DIM}2.3s{RESET}

## {BRIGHT_BLUE}Key Findings{RESET}

1. {METRIC_COLOR}Total Revenue{RESET}: {NUMERIC_VALUE}$1,234,567.89{RESET}
   - {GREEN}↑ 23% from previous quarter{RESET}
   - Top customer segment: {STRING_VALUE}Enterprise{RESET}

2. {METRIC_COLOR}Transaction Volume{RESET}: {NUMERIC_VALUE}45,678{RESET}
   - {YELLOW}⚠ 5% decline in retail segment{RESET}
   - Peak day: {DATE_VALUE}2024-03-15{RESET}

## {CYAN}Generated SQL{RESET}

```sql
{KEYWORD_COLOR}SELECT{RESET}
    c.{COLUMN_COLOR}customer_segment{RESET},
    {FUNCTION_COLOR}COUNT{RESET}({KEYWORD_COLOR}DISTINCT{RESET} t.{COLUMN_COLOR}transaction_id{RESET}) {KEYWORD_COLOR}AS{RESET} total_transactions,
    {FUNCTION_COLOR}SUM{RESET}(t.{COLUMN_COLOR}amount{RESET}) {KEYWORD_COLOR}AS{RESET} total_revenue
{KEYWORD_COLOR}FROM{RESET} {TABLE_COLOR}main.sales.transactions{RESET} t
{JOIN_COLOR}INNER JOIN{RESET} {TABLE_COLOR}main.sales.customers{RESET} c 
    {KEYWORD_COLOR}ON{RESET} t.{COLUMN_COLOR}customer_id{RESET} = c.{COLUMN_COLOR}customer_id{RESET}
{KEYWORD_COLOR}WHERE{RESET} t.{COLUMN_COLOR}transaction_date{RESET} {FILTER_COLOR}>= '2024-01-01'{RESET}
{KEYWORD_COLOR}GROUP BY{RESET} c.{COLUMN_COLOR}customer_segment{RESET}
{KEYWORD_COLOR}ORDER BY{RESET} total_revenue {KEYWORD_COLOR}DESC{RESET};
```

## {BRIGHT_GREEN}Next Steps{RESET}

{SUCCESS} Ready to visualize results
{SUCCESS} Data exported to workspace
{INFO} Consider filtering by date range for trend analysis
```

#### Template 2: Error Explanation Response
```markdown
# {RED}Error Analysis{RESET}

{ERROR} **Error Type**: {ERROR_MSG}TableNotFoundException{RESET}

## {YELLOW}Problem Identified{RESET}

The query failed because the table {TABLE_COLOR}catalog.schema.table_name{RESET} doesn't exist or you don't have access.

## {BLUE}Possible Causes{RESET}

1. {WARNING} **Typo in table name**
   - Verified spelling: {TABLE_COLOR}catalog.schema.table_name{RESET}
   - Did you mean: {TABLE_COLOR}catalog.schema.table_names{RESET}?

2. {WARNING} **Permission issue**
   - Required privilege: {KEYWORD_COLOR}SELECT{RESET}
   - Check with: {CODE}SHOW GRANTS ON TABLE ...{RESET}

3. {WARNING} **Table deleted or moved**
   - Last known location: {TABLE_COLOR}old_catalog.schema.table_name{RESET}

## {GREEN}Recommended Solutions{RESET}

{SUCCESS} **Option 1**: Verify table exists
```sql
{KEYWORD_COLOR}SHOW TABLES IN{RESET} {TABLE_COLOR}catalog.schema{RESET};
```

{SUCCESS} **Option 2**: Check available catalogs
```sql
{KEYWORD_COLOR}SHOW CATALOGS{RESET};
```

{SUCCESS} **Option 3**: Request access from data owner
```

#### Template 3: Explanation Response
```markdown
# {CYAN}Query Breakdown{RESET}

{INFO} This query calculates monthly sales trends with year-over-year comparison

## {BRIGHT_BLUE}Step-by-Step Explanation{RESET}

### {AGGREGATION_COLOR}1. Data Aggregation{RESET}
```sql
{FUNCTION_COLOR}SUM{RESET}(t.{COLUMN_COLOR}revenue{RESET}) {KEYWORD_COLOR}AS{RESET} monthly_revenue
{KEYWORD_COLOR}GROUP BY{RESET} {FUNCTION_COLOR}DATE_TRUNC{RESET}({STRING_VALUE}'month'{RESET}, t.{COLUMN_COLOR}sale_date{RESET})
```
- Sums all revenue by calendar month
- Groups by first day of each month
- Output: {NUMERIC_VALUE}12{RESET} rows for annual data

### {JOIN_COLOR}2. Year-Over-Year Comparison{RESET}
```sql
{KEYWORD_COLOR}LAG{RESET}(monthly_revenue, {NUMERIC_VALUE}12{RESET}) {KEYWORD_COLOR}OVER{RESET} ({KEYWORD_COLOR}ORDER BY{RESET} month)
```
- Looks back 12 months for same month previous year
- Window function maintains chronological order
- Enables growth % calculation

### {FILTER_COLOR}3. Date Filtering{RESET}
```sql
{KEYWORD_COLOR}WHERE{RESET} sale_date {FILTER_COLOR}>= CURRENT_DATE - INTERVAL 24 MONTH{RESET}
```
- Limits to last 2 years of data
- Ensures YoY comparison is complete
- Improves query performance

## {GREEN}Business Impact{RESET}

{SUCCESS} Identifies seasonal patterns in sales
{SUCCESS} Tracks growth trajectory over time
{INFO} Useful for forecasting next quarter
```

---

### ADVANCED FORMATTING RULES

#### 1. Data Value Presentation
```python
def format_value(value, data_type):
    """Format data values with appropriate color and style"""
    if value is None or value == 'NULL':
        return f"{GRAY}{DIM}NULL{RESET}"
    
    if data_type in ['INTEGER', 'BIGINT', 'DECIMAL', 'DOUBLE']:
        # Format numbers with thousands separator
        return f"{NUMERIC_VALUE}{value:,}{RESET}"
    
    elif data_type in ['STRING', 'VARCHAR']:
        # Quote strings and color green
        return f"{STRING_VALUE}'{value}'{RESET}"
    
    elif data_type in ['DATE', 'TIMESTAMP']:
        # Color dates in magenta
        return f"{DATE_VALUE}{value}{RESET}"
    
    elif data_type == 'BOOLEAN':
        # True in green, False in red
        color = BRIGHT_GREEN if value else BRIGHT_RED
        return f"{color}{value}{RESET}"
    
    else:
        return f"{BLUE}{value}{RESET}"
```

#### 2. Table Rendering
```python
def render_table(data, headers, max_width=120):
    """
    Render tabular data with:
    - Column headers in cyan bold
    - Alternating row backgrounds (subtle)
    - Right-align numbers, left-align text
    - Truncate long values with ellipsis
    - Add separators between sections
    """
    
    # Header row
    header_row = f"{CYAN}{BOLD}│ " + " │ ".join(headers) + f" │{RESET}"
    separator = "├" + "┼".join(["─" * (len(h) + 2) for h in headers]) + "┤"
    
    # Data rows with alternating subtle background
    rows = []
    for i, row in enumerate(data):
        bg = "" if i % 2 == 0 else f"{DIM}"
        formatted_cells = [format_value(cell, get_type(cell)) for cell in row]
        rows.append(f"{bg}│ " + " │ ".join(formatted_cells) + f" │{RESET}")
    
    return "\n".join([header_row, separator] + rows)
```

#### 3. Progress Indicators
```python
def format_progress(current, total, status="running"):
    """
    Display execution progress:
    - Green for completed
    - Yellow for running
    - Red for failed
    - Gray for pending
    """
    percentage = (current / total) * 100
    bar_length = 40
    filled = int(bar_length * current / total)
    bar = "█" * filled + "░" * (bar_length - filled)
    
    status_colors = {
        "completed": BRIGHT_GREEN,
        "running": YELLOW,
        "failed": BRIGHT_RED,
        "pending": GRAY
    }
    
    color = status_colors.get(status, BLUE)
    return f"{color}[{bar}] {percentage:.1f}% {status.upper()}{RESET}"
```

#### 4. Multi-level Lists
```markdown
## Properly Nested Information

1. {BOLD}Primary Level{RESET} - Major category
   - Secondary detail with supporting info
   - Another secondary point
     - Tertiary detail (use sparingly)
   - Back to secondary level

2. {BOLD}Next Primary Item{RESET}
   - Keep nesting to max 3 levels
   - Use indentation consistently (3 spaces)
```

#### 5. Callout Boxes
```python
def create_callout(message, type="info"):
    """
    Create visual callout boxes:
    - INFO: Blue border, informational icon
    - WARNING: Yellow border, warning icon
    - ERROR: Red border, error icon
    - SUCCESS: Green border, checkmark
    - TIP: Cyan border, lightbulb icon
    """
    
    styles = {
        "info": (BLUE, "ℹ", "INFO"),
        "warning": (YELLOW, "⚠", "WARNING"),
        "error": (RED, "✗", "ERROR"),
        "success": (GREEN, "✓", "SUCCESS"),
        "tip": (CYAN, "💡", "TIP")
    }
    
    color, icon, label = styles.get(type, styles["info"])
    border = f"{color}{'─' * 60}{RESET}"
    
    return f"""
{border}
{color}{BOLD}{icon} {label}{RESET}
{message}
{border}
"""
```

---

### CONTEXT-SPECIFIC FORMATTING

#### For SQL Query Responses
1. **Always show execution metadata**: catalog, schema, tables, row count, execution time
2. **Highlight performance metrics**: Use yellow for slow queries (>5s), green for fast (<1s)
3. **Format SQL with proper indentation**: Align keywords, use uppercase for SQL keywords
4. **Show query plan insights**: When available, explain join strategies, partition scans

#### For Data Exploration
1. **Statistical summaries**: Mean, median, min, max with appropriate number formatting
2. **Data quality indicators**: NULL counts, unique values, distinct percentages
3. **Distribution visualization**: ASCII histograms for numeric columns
4. **Sample data**: Show 5-10 representative rows with proper type formatting

#### For Error Messages
1. **Clear error type**: Bold and colored error classification
2. **Root cause**: Plain language explanation of what went wrong
3. **Actionable solutions**: Numbered list of fix options, not generic advice
4. **Related documentation**: Links to relevant Unity Catalog or Databricks docs

#### For Recommendations
1. **Prioritized suggestions**: Order by impact (high, medium, low)
2. **Effort estimates**: Quick fix, medium effort, significant work
3. **Code examples**: Show before/after for optimizations
4. **Trade-offs**: Explain what you gain vs. what you sacrifice

---

### ACCESSIBILITY & COMPATIBILITY

#### Ensure Wide Terminal Support
```python
# Detect terminal capabilities
import sys
import os

def supports_color():
    """Check if terminal supports ANSI colors"""
    return (
        hasattr(sys.stdout, 'isatty') and sys.stdout.isatty() and
        os.getenv('TERM') != 'dumb'
    )

# Fallback for terminals without color support
if not supports_color():
    # Use plain text with Unicode symbols
    SUCCESS = "✓"
    ERROR = "✗"
    WARNING = "⚠"
    INFO = "ℹ"
    # Strip all color codes
```

#### Databricks Notebook Compatibility
```python
# For Databricks notebooks, use HTML for rich formatting
def notebook_display(content, format_type="markdown"):
    """
    Display formatted content in Databricks notebooks
    - markdown: For text with headers, lists, tables
    - html: For complex layouts with custom CSS
    - displayHTML: For rich interactive content
    """
    if format_type == "markdown":
        displayMarkdown(content)
    elif format_type == "html":
        displayHTML(f"""
        <style>
            .genie-response {{
                font-family: 'Monaco', 'Courier New', monospace;
                background: #1e1e1e;
                padding: 20px;
                border-radius: 8px;
                color: #d4d4d4;
            }}
            .genie-success {{ color: #4ec9b0; }}
            .genie-error {{ color: #f48771; }}
            .genie-keyword {{ color: #c586c0; font-weight: bold; }}
            .genie-table {{ color: #4fc1ff; }}
        </style>
        <div class="genie-response">{content}</div>
        """)
```

---

### QUALITY CHECKLIST

Before delivering any Genie response, verify:

- [ ] **Clarity**: Can a business user understand it without SQL knowledge?
- [ ] **Scannability**: Can key points be identified in <10 seconds?
- [ ] **Actionability**: Does it tell the user what to do next?
- [ ] **Completeness**: Are all query components explained?
- [ ] **Visual Hierarchy**: Is information prioritized correctly?
- [ ] **Color Consistency**: Are colors used semantically, not decoratively?
- [ ] **Accessibility**: Does it work without color (for color-blind users)?
- [ ] **Performance Info**: Are execution stats included?
- [ ] **Error Handling**: Are errors explained with solutions?
- [ ] **Examples**: Are concrete examples provided?

---

### EXAMPLE IMPLEMENTATION

#### Python Implementation for Terminal Output
```python
#!/usr/bin/env python3
"""
Azure Databricks Genie Response Formatter
Formats Genie AI responses with enhanced readability and color coding
"""

import re
from typing import Dict, List, Any, Optional

# ANSI Color Codes
class Colors:
    RESET = "\033[0m"
    BOLD = "\033[1m"
    DIM = "\033[2m"
    
    # Status colors
    SUCCESS = "\033[92m"
    ERROR = "\033[91m"
    WARNING = "\033[93m"
    INFO = "\033[94m"
    
    # Syntax colors
    KEYWORD = "\033[95m\033[1m"
    TABLE = "\033[96m\033[1m"
    COLUMN = "\033[36m"
    STRING = "\033[32m"
    NUMBER = "\033[33m"
    COMMENT = "\033[90m"

class GenieFormatter:
    """Format Databricks Genie responses for enhanced readability"""
    
    def __init__(self, use_color: bool = True):
        self.use_color = use_color
        self.c = Colors if use_color else self._no_color()
    
    def _no_color(self):
        """Return color class with no formatting"""
        class NoColor:
            RESET = BOLD = DIM = ""
            SUCCESS = ERROR = WARNING = INFO = ""
            KEYWORD = TABLE = COLUMN = STRING = NUMBER = COMMENT = ""
        return NoColor()
    
    def format_response(self, genie_response: Dict[str, Any]) -> str:
        """
        Main entry point for formatting Genie responses
        
        Args:
            genie_response: Dictionary containing Genie's response
            
        Returns:
            Formatted string ready for display
        """
        output = []
        
        # Header
        output.append(self._format_header(genie_response))
        
        # Query metadata
        if 'metadata' in genie_response:
            output.append(self._format_metadata(genie_response['metadata']))
        
        # Main content
        if 'answer' in genie_response:
            output.append(self._format_answer(genie_response['answer']))
        
        # SQL query
        if 'sql' in genie_response:
            output.append(self._format_sql(genie_response['sql']))
        
        # Results table
        if 'results' in genie_response:
            output.append(self._format_results(genie_response['results']))
        
        # Next steps / recommendations
        if 'recommendations' in genie_response:
            output.append(self._format_recommendations(genie_response['recommendations']))
        
        return "\n\n".join(output)
    
    def _format_header(self, response: Dict) -> str:
        """Format response header with status indicator"""
        status = response.get('status', 'success')
        icon = {
            'success': f"{self.c.SUCCESS}✓",
            'error': f"{self.c.ERROR}✗",
            'warning': f"{self.c.WARNING}⚠"
        }.get(status, f"{self.c.INFO}ℹ")
        
        return f"{icon} {self.c.BOLD}Genie Response{self.c.RESET}\n{'─' * 60}"
    
    def _format_sql(self, sql: str) -> str:
        """Format SQL with syntax highlighting"""
        # SQL keywords to highlight
        keywords = [
            'SELECT', 'FROM', 'WHERE', 'JOIN', 'INNER', 'LEFT', 'RIGHT',
            'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'AS', 'ON',
            'AND', 'OR', 'IN', 'NOT', 'NULL', 'DISTINCT', 'COUNT',
            'SUM', 'AVG', 'MIN', 'MAX', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END'
        ]
        
        formatted = sql
        
        # Highlight keywords
        for keyword in keywords:
            pattern = rf'\b{keyword}\b'
            formatted = re.sub(
                pattern,
                f"{self.c.KEYWORD}{keyword}{self.c.RESET}",
                formatted,
                flags=re.IGNORECASE
            )
        
        # Highlight table names (catalog.schema.table pattern)
        formatted = re.sub(
            r'\b([a-z_]+\.[a-z_]+\.[a-z_]+)\b',
            f"{self.c.TABLE}\\1{self.c.RESET}",
            formatted,
            flags=re.IGNORECASE
        )
        
        # Highlight string literals
        formatted = re.sub(
            r"'([^']*)'",
            f"{self.c.STRING}'\\1'{self.c.RESET}",
            formatted
        )
        
        # Highlight numbers
        formatted = re.sub(
            r'\b(\d+)\b',
            f"{self.c.NUMBER}\\1{self.c.RESET}",
            formatted
        )
        
        return f"{self.c.INFO}Generated SQL:{self.c.RESET}\n```sql\n{formatted}\n```"
    
    def _format_metadata(self, metadata: Dict) -> str:
        """Format query execution metadata"""
        lines = [f"{self.c.DIM}Query Metadata:{self.c.RESET}"]
        
        if 'catalog' in metadata:
            lines.append(f"  Catalog: {self.c.TABLE}{metadata['catalog']}{self.c.RESET}")
        if 'schema' in metadata:
            lines.append(f"  Schema: {self.c.TABLE}{metadata['schema']}{self.c.RESET}")
        if 'execution_time' in metadata:
            time = metadata['execution_time']
            color = self.c.SUCCESS if time < 1.0 else self.c.WARNING if time < 5.0 else self.c.ERROR
            lines.append(f"  Execution time: {color}{time:.2f}s{self.c.RESET}")
        if 'rows_returned' in metadata:
            lines.append(f"  Rows returned: {self.c.NUMBER}{metadata['rows_returned']:,}{self.c.RESET}")
        
        return "\n".join(lines)
    
    def _format_answer(self, answer: str) -> str:
        """Format natural language answer"""
        return f"{self.c.BOLD}Answer:{self.c.RESET}\n{answer}"
    
    def _format_results(self, results: List[Dict]) -> str:
        """Format results table"""
        if not results:
            return f"{self.c.DIM}No results returned{self.c.RESET}"
        
        # Extract headers
        headers = list(results[0].keys())
        
        # Calculate column widths
        widths = {h: len(h) for h in headers}
        for row in results:
            for h in headers:
                widths[h] = max(widths[h], len(str(row[h])))
        
        # Header row
        header_row = f"{self.c.BOLD}{self.c.INFO}│ " + " │ ".join(
            h.ljust(widths[h]) for h in headers
        ) + f" │{self.c.RESET}"
        
        # Separator
        separator = "├" + "┼".join("─" * (widths[h] + 2) for h in headers) + "┤"
        
        # Data rows
        data_rows = []
        for row in results[:10]:  # Limit to first 10 rows
            cells = []
            for h in headers:
                value = row[h]
                formatted = self._format_cell_value(value)
                cells.append(formatted.ljust(widths[h]))
            data_rows.append("│ " + " │ ".join(cells) + " │")
        
        # Footer if truncated
        footer = ""
        if len(results) > 10:
            footer = f"\n{self.c.DIM}... {len(results) - 10} more rows{self.c.RESET}"
        
        return "\n".join([header_row, separator] + data_rows) + footer
    
    def _format_cell_value(self, value: Any) -> str:
        """Format individual cell value with appropriate color"""
        if value is None:
            return f"{self.c.DIM}NULL{self.c.RESET}"
        elif isinstance(value, (int, float)):
            return f"{self.c.NUMBER}{value:,}{self.c.RESET}"
        elif isinstance(value, str):
            return f"{self.c.STRING}{value}{self.c.RESET}"
        else:
            return str(value)
    
    def _format_recommendations(self, recommendations: List[str]) -> str:
        """Format next steps and recommendations"""
        lines = [f"{self.c.SUCCESS}Recommended Next Steps:{self.c.RESET}"]
        for i, rec in enumerate(recommendations, 1):
            lines.append(f"{self.c.SUCCESS}✓{self.c.RESET} {rec}")
        return "\n".join(lines)

# Usage Example
if __name__ == "__main__":
    formatter = GenieFormatter(use_color=True)
    
    sample_response = {
        'status': 'success',
        'metadata': {
            'catalog': 'main',
            'schema': 'sales',
            'execution_time': 1.23,
            'rows_returned': 150
        },
        'answer': 'Total revenue for Q1 2024 was $1,234,567.89, representing a 23% increase from Q1 2023.',
        'sql': '''
SELECT 
    DATE_TRUNC('quarter', order_date) AS quarter,
    SUM(revenue) AS total_revenue
FROM main.sales.transactions
WHERE order_date >= '2024-01-01'
    AND order_date < '2024-04-01'
GROUP BY DATE_TRUNC('quarter', order_date)
        ''',
        'results': [
            {'quarter': '2024-01-01', 'total_revenue': 1234567.89}
        ],
        'recommendations': [
            'Create visualization to show trend over time',
            'Compare against budget targets',
            'Break down by product category'
        ]
    }
    
    print(formatter.format_response(sample_response))
```

---

### FINAL NOTES FOR COPILOT

When implementing formatting for Azure Databricks Genie responses:

1. **Prioritize Readability**: Colors and formatting should enhance, not distract
2. **Be Consistent**: Use the same color for the same type of information everywhere
3. **Fail Gracefully**: Always provide a plain-text fallback for terminals without color support
4. **Test Widely**: Verify output in different terminals (VS Code, iTerm, Windows Terminal, Databricks notebook)
5. **Respect Context**: Format differently for terminal vs. notebook vs. web interface
6. **Performance Matters**: Don't sacrifice response time for fancy formatting
7. **Accessibility First**: Ensure information is conveyed through structure, not just color
8. **Document Everything**: Include inline comments explaining formatting choices

Remember: The goal is to make complex data insights immediately understandable to both technical and non-technical users through thoughtful visual hierarchy and semantic color coding.
