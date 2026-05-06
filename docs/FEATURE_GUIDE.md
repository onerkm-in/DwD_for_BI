# Feature Guide — AI Assistant for Power BI

> A plain-English walkthrough of every feature in the visual, with worked examples. Aimed at report authors, demo presenters, and anyone evaluating the tool.
>
> **Last updated:** 2026-05-06 (Wave 30)

---

## What this is in one paragraph

A Power BI custom visual that embeds a **natural-language AI backend** directly inside a Power BI report. Viewers either let it auto-generate descriptive analytics on whatever data is bound to the visual (the **AI Insights** tab) or ask their own questions in plain English (the **Chat** tab). The visual is **backend-agnostic** — it can connect to Databricks Genie (one of the supported backends today), Databricks AI Gateway (MCP), Azure OpenAI, or AWS Bedrock. The same Setup tab + Insights pipeline + Chat experience work identically across backends; only the connection routing changes.

---

## The two tabs

### AI Insights (default landing tab)
When the visual loads, it auto-runs a 5-stage pipeline:
1. **HEADLINE** — the one-sentence "what's the story"
2. **KPI SNAPSHOT** — top metrics with trend arrows
3. **TRENDS** — what changed period over period
4. **OPPORTUNITIES** — actionable findings
5. **RECOMMENDED ACTIONS** — imperative-verb next steps

Result is **cached for 30 min** so navigating away and back doesn't re-burn Genie calls.

### Chat
Free-form Q&A. Viewer types a question, gets back a narrative + table + chart + SQL + trace (toggleable views). Conversation persists across the session.

---

## Connection modes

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

## Setup tab — section by section

The Setup tab opens when you click the gear / Connected pill. Each section is collapsible. Status pills (green = configured, yellow = optional, red = needs attention) sit on every section header.

### Section 0 — Connection
**What:** Pick one of the five connection modes (above) and fill in the host + auth for that backend.

**Example:** For the Proxy mode (Databricks Genie via local proxy) you fill in `apiBaseUrl: http://127.0.0.1:8787` and a `proxyKey` (the shared key). For Azure OpenAI you fill in the endpoint URL + deployment name + key. The Setup tab reveals only the fields the chosen backend needs.

**Why it matters:** This is the only section the visual *requires* to function. Switching backends later is a single dropdown change.

---

### Section A — Profile & Identity
**What:** Pick which AI workspace (Genie space, Bedrock KB, Azure deployment, etc.) to talk to. Optionally bind a User Role measure for per-viewer personalization.

**Example:** For Databricks Genie, set `spaceId` to your Sales Genie space and `assistantProfile` to "sales" so the proxy routes correctly. For Azure OpenAI, set the deployment name. Bind your model's `Current User Role` measure to the User Role data role. Now answers reflect "you" — your region, your team — regardless of which backend serves them.

**Why it matters:** This is what makes one report personalized to many viewers without per-user setup, on any backend.

---

### Section B — AI Insights configuration
**What:** Choose preset stages, custom stages, or hybrid; tune the auto-Insights prompt; pick the metric direction rules (which metrics are "good when up" vs "good when down").

**Example:** For an HSE (safety) report, you'd flip `Incidents per 1000 hours` to `direction: down-is-good` so the insights pipeline correctly colors a *decrease* as green and an *increase* as red. Without this, fewer incidents would show as a red ▼ — confusing.

**Why it matters:** The 5-stage pipeline runs on autopilot — but only useful if it knows which way is "good" for your business.

---

### Section C — Runtime Scope (governance)
**What:** Soft governance layer — forbidden columns, mandatory row filter, read-only enforcement. These get **prepended to every AI request** as a scope prefix, regardless of backend.

**Example:** Set forbidden columns to `email, phone, ssn`. Now when a viewer asks "show me top 10 customers", the AI's answer omits the PII columns even though they exist in the table. This is a *prompt-level* guardrail — the underlying data platform's RBAC still owns the hard line.

**Why it matters:** Defense in depth. The sanitization layer ensures these inputs can't be subverted by prompt injection.

---

### Section D — Multi-workspace slots (1-4 AI workspaces)
**What:** Configure up to 4 AI workspaces — Customer / HSE / Sales / Operations etc. Each slot has its own label, profile, workspace ID, optional host override. Most useful with Databricks Genie multi-space, but the slot model works with any backend that supports per-domain workspaces.

**Example:** A leadership report can show 4 tabs: one per business domain. Each viewer's question routes to the right workspace, no domain bleed.

**Why it matters:** Lets one visual serve cross-functional teams without 4 separate visuals.

---

### Section E — Supervisor (orchestration)
**What:** Either point at a remote orchestration agent (e.g. Databricks Mosaic AI Supervisor) OR rely on the proxy's local "fuse" step that synthesizes answers from multiple workspaces (cheaper alternative, works across any backend mix).

**Example:** Viewer asks *"How is the business doing?"* — supervisor calls Sales, HSE, and Customer workspaces in parallel, then synthesizes: "Sales is up 12% but HSE incidents rose; customer NPS held flat." One unified answer instead of 3 separate ones.

**Why it matters:** The killer feature for executives who don't want to switch tabs.

---

### Section F — Backend orchestration (cost & policy)
**What:** Per-stage timeout, retry policy, batch sizing, rate-limit pacing. Most authors leave defaults.

**Why it matters:** Tunable for high-traffic reports.

---

### Section G — Workspace sync
**What:** Push your visual's local workspace metadata (sample questions, glossary, instructions) UP to the AI platform, or pull theirs DOWN. Currently wired for Databricks Genie; same shape works for any backend that exposes a workspace metadata API.

**Example:** You've curated 20 great sample questions in the visual. Click "Push to AI workspace" — they appear in the native Databricks Genie UI for everyone in your org. Now the work is reusable beyond Power BI.

**Why it matters:** Closes the loop between report-author work and the underlying AI platform — your governance work doesn't get trapped in the visual.

---

### Section H — SQL Configuration (the powerhouse)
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

## Power features (the demo gold)

### Multi-workspace sync mode
**What:** Toggle on the Chat tab — your question fans out to all configured workspaces simultaneously, side-by-side panes show each one's answer. Workspaces can be on the same backend (e.g., 4 Databricks Genie spaces) or even mixed across backends.

**Example:** Ask *"Top 5 issues this week"* across Sales / HSE / Customer panes. Three perspectives, one click.

---

### Compare mode (AI Insights)
**What:** Side-by-side AI Insights for two scopes (e.g., East vs West region, Q1 vs Q4).

**Example:** Set Compare to "Region: East vs West". Insights tab now shows two columns. Yellow highlights call out the largest deltas.

---

### Supervisor mode
Already covered in Section E — orchestrates 3-4 workspaces and returns one synthesized answer with a confidence score.

---

### Confidence score
**What:** Every answer gets a 0-100 score with a business-language reason ("Numbers reconcile across breakdowns" / "Source SQL hit a single fact table" / etc.). Asynchronous — doesn't block render.

**Example:** "Sales answer: 84% confidence — high alignment between the totals and the breakdowns." Builds viewer trust.

---

### Confidence panel
Click the confidence pill to open a session-wide log of every score with reasons. Spot patterns ("supervisor mode answers consistently lower than single-workspace" → maybe revisit fusion prompt).

---

## Governance & security

| Layer | What it does |
|---|---|
| **Wave 22 sanitization** | Strips control chars, blocks DML keywords, escapes template variables in every Section C input. The prompt-injection moat. |
| **Section C runtime scope** | Soft prompt-level governance (forbidden columns, row filter, read-only). |
| **Section H SQL Configuration** | CTE pre-filter + forbidden tables. The data-shape guardrail. |
| **Wave 28 PII redaction** | Proxy strips emails, phone numbers, tokens from feedback logs and error messages. |
| **Direct-mode error redaction** | Even in Direct mode, error messages are sanitized before reaching the chat bubble — no PAT leaks. |
| **Setup access toggle** | `setupAccessEnabled` hides the Setup tab from non-author viewers. **Defaults to OFF — viewers cannot see the security posture inline.** Authors who want viewers to see scope/governance posture must turn this on, which exposes the full Setup tab; alternatively, surface scope context inside report-level annotations. (See HOTSPOT in `docs/PEPPULSE_NARRATIVE_AUDIT.md`.) |

---

## Performance features

| Feature | What it does |
|---|---|
| **AI Insights cache** | 30-min TTL, two-tier (memory + localStorage). Cache key includes a schema fingerprint so swapping bound fields invalidates correctly. |
| **Lazy-loading** | Compare-mode panel and SQL formatter (~80 KB) load on demand, keeping the .pbiviz under 250 KB. |
| **Inter-batch pacing** | Insights stages run in pairs with a 2-second pause between batches to stay under per-backend rate limits (e.g., Databricks' 5 req/min/workspace). UI surfaces "Pacing requests…" so it doesn't look stuck. |
| **Adaptive long-poll** | Long-running queries poll back off intelligently as they take longer. |
| **HTTP keep-alive** | Proxy reuses upstream connections — saves ~200ms per request. |

---

## Customization

| Feature | What it does |
|---|---|
| **Theme** | Auto-picks light/dark from Power BI; respects your report color palette via CSS custom properties. |
| **Header toggle** | `showHeader` hides the entire visual header strip when you want the visual to feel native to the canvas. |
| **Header Icon picker** | 6 inline-SVG presets (chat / sparkle / brain / bolt / chat+sparkle / none). Default = chat+sparkle. |
| **Compact mode** | Auto-tightens padding when the visual is sized small. |
| **UI scale** | Manual override for compact / standard / comfortable density. |

---

## Author tools (the gear modal)

| Tool | Use it for |
|---|---|
| **Diagnostics** | See exactly what context + filters + role get sent to the AI backend on the next call. Trim noise here. |
| **Session Log** | Every API call, error, retry, cache hit/miss. Exportable. |
| **Test Connection** | One-click connectivity probe. |
| **Test Question** | Sends a lightweight validation question end-to-end. |
| **Proxy Health** | Live status of your proxy. |
| **Reset Defaults (per section)** | Roll back any section without touching others. Confirmation modal so misclicks don't erase work. |

---

## What's coming next

Roadmap items being planned:
- **Wave 31** — Single source of truth for config (visual settings push to proxy via inline headers, no manual config.json sync)
- **Wave 32** — First-time setup wizard + recipe library + one-click "Test my whole config" + Authoring Mode mode-aware progressive disclosure (so picking AI-assisted promotes "Suggest from data" to position 2 and hides the manual JSON editor by default). See [WAVE_32_SPEC.md](WAVE_32_SPEC.md).
- **Wave 33** — Dark mode parity sweep + viewer-facing scope/governance pill (closes the "trust visible to viewers" gap surfaced in [PEPPULSE_NARRATIVE_AUDIT.md](PEPPULSE_NARRATIVE_AUDIT.md)) + trend-pill consistency fix (▲/▼/▬ + colors flow uniformly across HEADLINE / TRENDS / tables / KPI tiles, with neutral fallback when no prior-period delta)
- **Wave 34** — Multi-source AI workspace support
- **Wave 35 — Custom SQL Authoring Mode** — fourth Authoring Mode where each section is a direct SQL query (deterministic KPIs, no AI variance). Stacks with Section H CTE governance. Killer for regulatory / financial-close numbers that must be exact. ~7 dev-days. See [WAVE_35_SPEC.md](WAVE_35_SPEC.md).
- **Azure App Service** deployment template (proxy in the cloud, secrets in Key Vault, Managed Identity for auth)

---

## Cross-references

- [REPORT_AUTHOR_GUIDE.md](REPORT_AUTHOR_GUIDE.md) — author checklist + prompt engineering best practices
- [SECTION_H_SQL_CONFIGURATION.md](SECTION_H_SQL_CONFIGURATION.md) — full Section H reference with 8-row coverage matrix
- [ARCHITECTURE_DESIGN.md](ARCHITECTURE_DESIGN.md) — system topology + cost ladder + security tiers
- [MULTI_GENIE_SPACES_SETUP.md](MULTI_GENIE_SPACES_SETUP.md) — multi-space deep dive
- [GATEWAY_MCP.md](GATEWAY_MCP.md) — AI Gateway / MCP transport (preview status)
- [HANDOVER.md](../HANDOVER.md) — chronological session-by-session shipment log

**Forum-prep package (added May 2026):**
- [PEPPULSE_NARRATIVE_AUDIT.md](PEPPULSE_NARRATIVE_AUDIT.md) — honest alignment check between executive narrative and what the code does
- [WAVE_32_SPEC.md](WAVE_32_SPEC.md) — onboarding wizard + recipe library + whole-config test (6.5 + 1 dev-days)
- [WAVE_35_SPEC.md](WAVE_35_SPEC.md) — Custom SQL Authoring Mode (~7 dev-days)
- [UX_RESEQUENCING_AUDIT.md](UX_RESEQUENCING_AUDIT.md) — feature ordering recommendations for AI Insights / Chat / Setup
- [COMPETITIVE_COMPARISON.csv](COMPETITIVE_COMPARISON.csv) / [.xlsx](COMPETITIVE_COMPARISON.xlsx) — vs Power BI Q&A, Copilot, Tableau Pulse, ThoughtSpot, Looker, Databricks standalone
- [PRESENTATION.pptx](PRESENTATION.pptx) — leadership deck

---

*Questions or gaps? Open an issue or ping the maintainer.*
