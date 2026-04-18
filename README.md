# Databricks Genie AI Assistant for Power BI

> **Enterprise AI/BI assistant powered by Databricks Genie, embedded as a
> Power BI custom visual.**

Ask business questions in natural language from inside a Power BI report.
Databricks Genie translates them into SQL, executes against your governed
data, and returns answers — all without leaving the report canvas.

---

> [!CAUTION]
> **AI-Generated Content Warning**
>
> This tool uses Databricks Genie, which is powered by large language models.
> AI-generated answers, SQL queries, and summaries **can be incorrect,
> incomplete, or misleading**. Always verify output against authoritative
> data sources before making business decisions.
>
> **Do not use this tool as the sole basis for financial, legal, medical, or
> regulatory decisions.** See [DISCLAIMER.md](./DISCLAIMER.md) for full
> details.

---

## Documentation

- [docs/README.md](./docs/README.md) — documentation map and repo layout
- [docs/reviews/CODE_REVIEW_2026-04-18.md](./docs/reviews/CODE_REVIEW_2026-04-18.md) — detailed code review findings and residual risks
- [docs/reviews/VERIFICATION_REPORT.md](./docs/reviews/VERIFICATION_REPORT.md) — current repo review and remaining gaps
- [docs/reviews/FEATURE_LINEAGE.md](./docs/reviews/FEATURE_LINEAGE.md) — end-to-end feature lineage across code, config, and report assets
- [docs/archive/README.md](./docs/archive/README.md) — archived reference bundle and superseded audit material

---

## Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) 18+ (for building and proxy)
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
| **Optional — API Base URL Override** | Point to a local proxy (`http://localhost:8787`) or hosted gateway |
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
| **Interaction — Apply Report Filters** | Let guided selectors apply Power BI filters |
| **Developer Mode** | Show setup diagnostics and reasoning tools |

### 5. (Optional) Start the local proxy

The proxy is useful when Power BI Desktop blocks direct browser-to-Databricks
requests, or when you want assistant-profile routing.

```bash
# Copy and fill in credentials
cp .env.example .env

# Start the proxy
node scripts/genie-proxy.mjs --port=8787
```

Then set **API Base URL Override** to `http://localhost:8787` in the visual
format pane.

Optional proxy environment flags in `.env`:

- `INJECT_TOKEN` forces the proxy to use a server-side Databricks token instead of any token sent by the visual.
- `VISUAL_ENABLED=false` disables assistant routes and makes `/health` report a disabled state.

### 6. Ask a question

Go to the visual's chat area and use a guided action or type a freeform
question. Genie will execute SQL against your governed data and return an
answer.

---

## Architecture

```
Power BI Report
  └─ Custom Visual (React + TypeScript)
       ├─ Direct mode → Databricks Genie REST API
       └─ Proxy mode  → scripts/genie-proxy.mjs → Databricks Genie REST API
```

- **4 source files** in `genieChatVisual/src/`: `visual.tsx`, `genie.ts`,
  `settings.ts`, `contextBuilder.ts`
- **Zero external npm packages** in the visual beyond PBI SDK + React
- **Zero dependencies** in the proxy (Node.js built-ins only)
- **XMLHttpRequest** for all API calls (PBI Desktop blocks `fetch()` in
  sandboxed iframes)
- **LESS** for styles with CSS custom properties for theming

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

- **Single interaction mode** — the shipped visual is a guided chat experience. The archived multi-mode concepts remain reference material, not active code.
- **Chart view is intentionally lightweight** — query results can switch between narrative, chart, and table, but chart recommendations and advanced formatting are still basic.
- **Feedback persistence is proxy-only** — direct mode keeps the in-visual feedback state but cannot store it server-side.
- **`pbiviz package` shows warnings** — certificate and optional-feature
  warnings are non-blocking and expected.
- **Static WebAccess allowlist** — if your Databricks host pattern isn't
  covered by `*.databricks.com` / `*.azuredatabricks.net`, update
  `capabilities.json` and rebuild.

---

## Project Structure

```
genieChatVisual/          ← Power BI custom visual
  src/
    visual.tsx            ← React UI, chat state, formatting model
    genie.ts              ← Databricks Genie REST client (XHR)
    settings.ts           ← Format-pane cards and property mapping
    contextBuilder.ts     ← Power BI DataView → context string
  style/visual.less       ← Tokenized CSS via custom properties
  capabilities.json       ← Data roles, format-pane objects, WebAccess
  pbiviz.json             ← Visual metadata and version
docs/
  reviews/                ← Current verification and maintenance notes
  archive/                ← Archived reference bundle and superseded audits
scripts/
  genie-proxy.mjs         ← Zero-dependency Node.js proxy server
  new-powerbi-sandbox.mjs ← Cross-platform sandbox bootstrapper
  New-PowerBISandbox.ps1  ← Windows PowerShell sandbox helper
python/                   ← Databricks API explorer scripts
outputs/                  ← Proxy feedback logs (git-ignored)
```

---

## Security

- The proxy validates target hosts against an allowlist
  (`.databricks.com`, `.azuredatabricks.net`) to prevent SSRF.
- PATs are never logged, stored on disk, or echoed in error responses.
- Set `GENIE_CORS_ORIGIN` in `.env` to restrict CORS when deploying the
  proxy beyond localhost.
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
