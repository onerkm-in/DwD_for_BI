# DwD AI Assistant for PBI — Claude Code Guide

## Project in one line

Power BI custom visual that embeds Databricks Genie (natural language → SQL) as a two-tab UI (AI Insights + Chat) inside Power BI reports.

## Key directories

| Path | Purpose |
|------|---------|
| `genieChatVisual/src/visual.tsx` | Main React UI (~2200 lines) — state, tabs, orchestration |
| `genieChatVisual/src/genie.ts` | Databricks Genie REST client — **XHR only, never fetch** (PBI Desktop sandbox blocks fetch) |
| `genieChatVisual/src/contextBuilder.ts` | Power BI DataView → Genie context string, PII redaction |
| `genieChatVisual/src/visualHelpers.ts` | `buildInsightsStagePrompts` (6 stages), formatting helpers |
| `genieChatVisual/src/settings.ts` | Format-pane settings model (connection, security, instructions, insights, theme, KB, multi-space) |
| `genieChatVisual/capabilities.json` | Data roles, WebAccess allowlist, format-pane objects |
| `proxy/server.js` | Express proxy — CORS bypass, auth routing, rate limiting, feedback log |
| `proxy/config.example.json` | Profile template (`proxy/config.json` is gitignored — real creds) |

## Canonical run sequence (must pass before every commit)

```powershell
# Set Node 20 first — Node 24 crashes pbiviz packaging (see tripwires)
$env:PATH = "C:\Users\rajes\AppData\Local\node20;$env:PATH"

cd D:\Working_Folder\Projects\DwD_AI_Assistant_for_PBI\genieChatVisual
npm run lint
npx tsc --noEmit
npm test
npm run package      # emits dist/*.pbiviz

cd D:\Working_Folder\Projects\DwD_AI_Assistant_for_PBI\proxy
npm test

cd D:\Working_Folder\Projects\DwD_AI_Assistant_for_PBI
pwsh -NoProfile -File .\scripts\smoke-full.ps1
pwsh -NoProfile -File .\scripts\smoke-rls-ols.ps1
```

After `npm run package`, deploy to both PBIP sandboxes by extracting the `.pbiviz` zip and copying `package.json` + `resources/*.pbiviz.json` into:
- `SampleSuperStoreAnalysis.Report/CustomVisuals/genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5/`
- `SampleSuperStoreHSE.Report/CustomVisuals/genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5/`

## Tripwires

**Node 20 required for packaging**
`powerbi-visuals-tools` 7.x crashes on Node 24 at `WebPackWrap.configureAPIVersion`. Node 20.19.1 portable is at `C:\Users\rajes\AppData\Local\node20`. Always prepend it to PATH before `npm run package`.

**Use `127.0.0.1`, not `localhost`, for proxy URLs**
On Windows, `localhost` resolves to `::1` (IPv6) first. If the proxy binds IPv4-only every request pays a ~2s fallback penalty. Proxy now dual-binds (`127.0.0.1` + `::1`). All PBIP `visual.json` files and scripts use `127.0.0.1:8787`.

**XHR only in genie.ts — never use fetch**
Power BI Desktop's visual sandbox blocks `fetch`. `genie.ts` uses `XMLHttpRequest` throughout. Do not replace with fetch.

**Security badge ≠ enforcement**
The "Scope-only" / "Unrestricted" badge in the visual is informational only. It does NOT enforce RLS or OLS — that is governed by Databricks Unity Catalog. The smoke script `smoke-rls-ols.ps1` tests bypass behaviour by design (expected).

**LESS must be imported in TypeScript**
`import "../style/visual.less"` must stay in `visual.tsx`. Setting `pbiviz.json.style` alone is not sufficient — the build succeeds but `content.css` is missing from the output.

**Session 16 "Commits: pending" note**
Session 16 changes (aria-hidden SVGs, solution blueprint docs) were committed as part of `c0d9cd3` and earlier. The "pending" note in HANDOVER.md Session 16 is stale by design (LIFO entries are never edited).

## Connection modes

1. **Direct** — PAT auth straight to Databricks Genie REST API
2. **Proxy** — local Express proxy at `127.0.0.1:8787` (CORS bypass + profile routing)
3. **Gateway (MCP)** — Databricks AI Gateway
4. **Azure OpenAI** — Azure OpenAI endpoint
5. **AWS Bedrock** — Bedrock Knowledge Base

## Test counts (last passing run)

- `vitest`: 325 tests
- `jest` (proxy): 48 tests
- Smoke: `smoke-full.ps1` 10/10 · `smoke-rls-ols.ps1` 4/4
