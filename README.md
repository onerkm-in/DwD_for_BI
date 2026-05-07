# Genie for Power BI

> **Enterprise AI/BI assistant powered by Databricks Genie, embedded as a
> Power BI custom visual.**

Ask business questions in natural language from inside a Power BI report.
Databricks Genie translates them into SQL, executes against your governed
data, and returns answers — all without leaving the report canvas.

---

> [!NOTE]
> **Using PepPulse with AI**
>
> PepPulse uses AI to summarize and explore your bound data. **Verify numbers
> in critical workflows** — treat insights as a starting point for discussion,
> not a final answer.
>
> For governed scenarios (finance close, regulatory reporting), pair with
> deterministic SQL sections (**Section H + Custom SQL Mode**) so numbers come
> from your warehouse and AI handles the narrative around them.
>
> → Full disclaimer: [DISCLAIMER.md](./DISCLAIMER.md)

---

## Documentation

- [docs/DOCUMENT_MAP.md](./docs/DOCUMENT_MAP.md) — **canonical doc network** (every file, audience, cross-references)
- [docs/RELEASE_NOTES.md](./docs/RELEASE_NOTES.md) — customer-facing release log (newest at top)
- [docs/REPORT_AUTHOR_GUIDE.md](./docs/REPORT_AUTHOR_GUIDE.md) — author-side configuration guide
- [docs/FEEDBACK_TRACKER.md](./docs/FEEDBACK_TRACKER.md) — every BUG-NNN / IDEA-NNN with status
- [docs/RELEASE_CHECKLIST.md](./docs/RELEASE_CHECKLIST.md) — local release gate (`scripts/release-check.ps1`)
- [docs/archive/README.md](./docs/archive/README.md) — archived reference bundle and superseded audit material

---

## Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) 18 - 22 (>=18 <23). Node 23+ crashes `pbiviz`; project pin is Node 20.
- [Power BI Desktop](https://powerbi.microsoft.com/desktop/) (April 2024+)
- A Databricks workspace with a configured
  [Genie space](https://docs.databricks.com/en/genie/index.html)
- A Databricks Personal Access Token (PAT)

### 1. Install dependencies

```bash
cd genieChatVisual
npm install
```

### 2. Build the visual

```bash
npm run lint
npm run typecheck
npm run package
```

### 3. Import into Power BI Desktop

1. Open your `.pbip` report (or create a new one).
2. Go to **…** → **Import a visual from a file** → select the `.pbiviz`
   from `genieChatVisual/dist/`.
3. Add the visual to the canvas and bind at least one dimension and measure.

### 4. Configure the visual

Open **Format visual → Genie Settings** and fill in:

| Setting | Description |
|---------|-------------|
| **Step 1 — Databricks Workspace URL** | Full workspace URL, e.g. `https://adb-<id>.<region>.azuredatabricks.net` |
| **Optional — API Base URL Override** | Point to a local proxy (`http://127.0.0.1:8787`) or hosted gateway |
| **Step 2 — Assistant Profile** | Proxy mode: the routing profile name |
| **Fallback — Access Token** | Direct mode: a Databricks PAT |
| **Fallback — Genie Space ID** | Direct mode: the Genie room ID |
| **Validation — Genie View Fields** | Comma-separated field names from your Genie metric view |
| **Prompt — Domain Guidance** | Optional business rules included with every question |
| **Experience — User Mode** | `executive`, `manager`, `analyst`, or `frontline` |
| **Privacy — Send Report Context To Genie** | Disable to keep Power BI context values inside the report and send only the typed question plus business guidance |
| **Appearance — Dark Mode** | Toggle light/dark theme |
| **Validation — Show Generated SQL** | Show SQL returned by Genie |
| **Validation — Show Trace Controls** | Show routing/orchestration traces |
| **Interaction — Show Guided Filters** | Display guided filter selectors in the chat area |
| **Interaction — Apply Report Filters** | Let guided selectors apply Power BI filters |
| **Developer Mode** | Show setup diagnostics and reasoning tools |
| **AI Insights Prompt** | Optional custom prompt for the AI Insights tab. Leave blank to auto-generate from bound fields |

### 5. (Optional) Start the local proxy

The proxy is required when Power BI Desktop blocks direct browser-to-Databricks
requests (the most common scenario), or when you want assistant-profile routing.

```bash
# Copy and fill in credentials
cd proxy
copy config.example.json config.json
# Edit config.json with your Databricks host, PAT, and spaceId

# Start the proxy
node server.js
```

The proxy runs on port 8787 by default. Set **API Base URL Override** to
`http://localhost:8787` in the visual format pane.

The proxy automatically:
- Routes requests to the correct Databricks workspace via named profiles
- Enriches poll responses with query result data (columns + rows) for table/chart rendering
- Stores feedback to `outputs/genie-feedback.jsonl`

### 6. Ask a question

Go to the visual's chat area and use a guided action or type a freeform
question. Genie will execute SQL against your governed data and return an
answer.

---

## AI Insights

AI Insights turns the data already bound to the Power BI visual into a structured business narrative: headline, KPI snapshot, trends, regional or category detail, risks, and recommended actions. It is designed for report authors who want explainable insight text next to the numbers without building a separate analysis workflow.

Authors can configure the experience in three ways. Manual mode lets you write the exact insight sections and guidance yourself. Preset mode starts from domain-ready section libraries for areas such as sales, operations, healthcare, HR, or finance. AI-assisted mode uses the selected fields and guidance to assemble a tailored insight pipeline for the current report context.

The visual is built to keep generated output stable and report-ready. It keeps currency formatting consistent, aligns time scope across sections, handles metrics where lower values are better, enforces custom section headings, and waits for the correct DataView before running analysis. These safeguards help the narrative stay consistent with the visible report state.

**What you configure:** `insightsDomain`, `insightsCustomSections`, `metricDirectionRules`, and `insightsDomainGuidance`.
Tune the domain, section structure, KPI direction rules, and AI-specific business guidance to match how your report audience makes decisions.

For deeper setup details, see the [AI Insights configuration documentation](./docs/REPORT_AUTHOR_GUIDE.md#ai-insights-tab).

---

## Architecture

```
Power BI Report
  └─ Custom Visual (React 19 + TypeScript 5.5)
       ├─ Direct mode → Databricks Genie REST API
       └─ Proxy mode  → proxy/server.js (Express) → Databricks Genie REST API
```

- `genieChatVisual/src/` is now a multi-module folder. The largest entries:
  `visual.tsx` (~5,200 lines — split candidate), `visualHelpers.ts` (~1,900),
  `setupStep5.tsx` (~3,000), `settings.ts` (~1,200), plus `genie.ts`,
  `contextBuilder.ts`, `insightsCache.ts`, `promptRedaction.ts`, and the
  setup-step / knowledge-base / theme modules.
- **Two-tab UI**: ✨ AI Insights (auto-generated analytics, default tab) |
  💬 Chat (conversational Q&A)
- **AI Insights** auto-fires a descriptive analytics prompt on load using
  bound fields; results stream across **5 progressive stages** (Headline +
  KPI Snapshot → Trends → Drivers → Risks → Recommended Actions) so the
  first section paints in seconds instead of waiting for the full report.
  Results are cached and can be regenerated.
- **Security posture badge** (🛡 *Scope-only*) in the visual header makes
  the trust boundary explicit: Power BI page filters, slicers, and
  cross-filters are forwarded to Genie as an **`## ACTIVE FILTERS
  (MANDATORY SCOPE)`** prompt block. RLS / OLS / USERPRINCIPALNAME roles
  are **not** enforced — Genie runs through a shared service identity, so
  regulated data must be governed by Unity Catalog row filters + column
  masks and OAuth on-behalf-of.
- **Dev tools modal** accessible via gear icon (always visible) — Diagnostics
  and Session Log for troubleshooting
- **Proxy** in `proxy/server.js`: Express-based, enriches query results inline,
  stores feedback, supports named profiles via `config.json`
- **XMLHttpRequest** for all API calls (PBI Desktop blocks `fetch()` in
  sandboxed iframes)
- **LESS** for styles with tokenized theme variables (light + dark)

---

## Python API Explorer

This repo also includes a set of Python scripts for exploring Databricks
workspace APIs. See the `python/` directory:

```bash
pip install -r requirements.txt
cp .env.example .env        # fill in DATABRICKS_HOST and DATABRICKS_TOKEN
python python/run_all.py    # runs all explorers; 11_genie.py activates when GENIE_DEFAULT_SPACE_ID is set
```

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|-------------|-----|
| Network error / "Request failed" | PBI Desktop blocks custom visual internet access | Check **File → Options → Security** settings; try proxy mode |
| Direct mode fails, proxy works | Browser request blocked before HTTP response | Use `API Base URL Override` with the local proxy |
| Genie Settings missing in format pane | Stale visual imported | Remove visual, re-import latest `.pbiviz` |
| Field validation warning | One or more bound Power BI fields are missing from the configured Genie field list | Update **Genie View Fields** to include the fields bound to the visual |
| Feedback not stored | Direct mode has no backend persistence | Use proxy mode; check `outputs/genie-feedback.jsonl` |
| Weak answer quality | No fields bound or no domain guidance | Bind dimensions + measures; add domain guidance |
| `pbiviz package` shows warnings | Certificate and optional-feature warnings | Non-blocking; expected behavior |

**Power BI compatibility:**
- **Power BI Desktop:** fully supported (recommended)
- **Power BI Service:** supported when WebAccess is approved by tenant admin
- **Power BI Embedded / Fabric:** supported with appropriate capacity settings

---

## Known Limitations

- **Proxy mode recommended** — direct browser-to-Databricks requests are
  blocked by CORS in most environments. Use the proxy for reliable operation.
- **Chart view is mid-weight** — bar, line, area, donut, and clustered bar
  charts with automatic series extraction and chart type recommendations.
  Advanced chart formatting (axis labels, legends) is basic.
- **Feedback persistence is proxy-only** — direct mode keeps the in-visual
  feedback state but cannot store it server-side.
- **`pbiviz package` shows warnings** — certificate and optional-feature
  warnings are non-blocking and expected.
- **Static WebAccess allowlist** — if your Databricks host pattern isn't
  covered by `*.databricks.com` / `*.azuredatabricks.net`, update
  `capabilities.json` and rebuild.
- **PAT-only authentication** — Service Principal OAuth and Azure AD SSO
  are planned but not yet implemented.

---

## Project Structure

```
genieChatVisual/          ← Power BI custom visual
  src/
    visual.tsx            ← React UI, chat state, AI Insights, formatting (~5,200 lines — split candidate)
    visualHelpers.ts      ← Stage-prompt assembly, formatters, KB hints (~1,900 lines)
    setupStep5*.tsx       ← In-visual Setup tab (sections 0..G, Guided wizard, validation)
    settings.ts           ← Format-pane cards and property mapping
    genie.ts              ← Databricks Genie REST client (XHR-only — fetch is blocked in PBI Desktop)
    contextBuilder.ts     ← Power BI DataView → context string + PII redaction
    insightsCache.ts      ← AI Insights two-tier cache + key fingerprint
    promptRedaction.ts    ← Last-line scrubber for author-supplied prompt fields
    knowledgeBase.ts      ← Analytics rule-set injection
    themeConfig.ts        ← Theme tokens + cascade
  style/visual.less       ← Tokenized LESS with theme variables (light + dark)
  capabilities.json       ← Data roles, format-pane objects, WebAccess
  pbiviz.json             ← Visual metadata and version
proxy/                    ← Node.js Express proxy server
  server.js               ← Proxy with query result enrichment + feedback persistence
  config.json             ← Named profiles with host/token/spaceId (gitignored)
  config.example.json     ← Template for config.json
docs/
  REPORT_AUTHOR_GUIDE.md  ← Setup and configuration guide for report authors
  DOCUMENT_MAP.md         ← Canonical doc network and update protocol
  FEEDBACK_TRACKER.md     ← Every BUG-NNN / IDEA-NNN with status
  RELEASE_NOTES.md        ← Customer-facing release log (newest at top)
  RELEASE_CHECKLIST.md    ← Local release gate (laptop = production)
  GATEWAY_MCP.md          ← Gateway/MCP setup + implementation gap
  ANALYTICS_KNOWLEDGE_BASE.md ← DAX/SQL patterns the visual leans on
  PROJECT_MEMORY_DISCOVERY.md ← Audit + fix-phase memory
  MULTI_GENIE_SPACES_SETUP.md ← Multi-space provisioning
  SETTINGS_COCKPIT_REFACTOR_SCREENING.md ← IDEA-038 screening
  adr/                    ← Architecture decision records (6 ADRs)
  archive/                ← Archived reference bundle and superseded audits
scripts/
  genie-proxy.mjs         ← Legacy zero-dependency proxy (superseded by proxy/)
  llm_onboard.py          ← Session entry-point briefing
  llm_wrapup.py           ← Session exit-point checks
  smoke-full.ps1          ← End-to-end smoke (10/10)
  smoke-rls-ols.ps1       ← UC governance bypass smoke (4/4)
  release-check.ps1       ← Local release gate (lint + tsc + tests + smoke + package)
python/                   ← Databricks API explorer scripts
outputs/                  ← Proxy feedback logs (git-ignored)
```

---

## Security

- The proxy validates target hosts against an allowlist
  (`.databricks.com`, `.azuredatabricks.net`) to prevent SSRF.
- PATs are never logged, stored on disk, or echoed in error responses.
- `config.json` is gitignored to prevent credential leakage.
- See [SECURITY.md](./SECURITY.md) for vulnerability reporting.

---

## Legal

- [LICENSE](./LICENSE) — MIT
- [DISCLAIMER.md](./DISCLAIMER.md) — AI accuracy, data flow, regulated
  industries
- [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) — dependency
  license manifest

### Trademarks

**Power BI** and **Microsoft Fabric** are trademarks of Microsoft
Corporation. **Databricks** and **Genie** are trademarks of Databricks, Inc.
This project is not affiliated with, endorsed by, or sponsored by Microsoft
or Databricks.

### AI Assistance Disclosure

Portions of this project were developed with the assistance of AI coding
tools (GitHub Copilot, Claude). All AI-generated code was reviewed, tested,
and integrated by the project maintainer(s).

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). All commits require DCO sign-off.

## Code of Conduct

See [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).
