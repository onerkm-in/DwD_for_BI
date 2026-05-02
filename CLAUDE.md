# DwD AI Assistant for PBI — Claude Code Guide

## AI Onboarding (read first — applies to every LLM)

**Entry point:** at the very start of every session, run:

```bash
python scripts/llm_onboard.py --terse
```

This prints, in one sweep:
- Crash recovery context if the prior session didn't wrap up (git status, files changed since prior HEAD, latest HANDOVER block, IN PROGRESS tracker items).
- The 10 canonical docs (CLAUDE.md, **AGENDA.md**, HANDOVER.md, README.md, all `docs/*.md`).
- The full auto-memory directory (Claude Code per-project memory — what was learned across sessions).
- The last 40 lines of each proxy log (`proxy.out.log`, `proxy.err.log`, `feedback.log`).
- The last 20 git commits.

Mode flags: `--terse` (40-line caps per file), `--no-memory`, `--no-logs`, `--no-git`, `--paths-only`, `--goal "..."`.

**Exit point:** before ending any meaningful work, run:

```bash
python scripts/llm_wrapup.py --note "one-line summary of what shipped"
```

The wrap-up script verifies HANDOVER.md was touched this session (and FEEDBACK_TRACKER.md if code changed), then marks `.dwd-session.state.json` complete. If checks fail, the script refuses to mark the session complete — the next session will then see it as crashed and pick up the in-flight context. Use `--force` only when you're knowingly skipping a doc update.

State file `.dwd-session.state.json` is gitignored. Full doc list and crash-detection details are in [scripts/llm_onboard.py](scripts/llm_onboard.py).

## Project in one line

Power BI custom visual that embeds Databricks Genie (natural language → SQL) as a two-tab UI (AI Insights + Chat) inside Power BI reports.

## Key directories

| Path | Purpose |
|------|---------|
| `genieChatVisual/src/visual.tsx` | Main React UI (~5,200 lines) — state, tabs, orchestration. Split candidate (see Codex Review #2). |
| `genieChatVisual/src/genie.ts` | Databricks Genie REST client — **XHR only, never fetch** (PBI Desktop sandbox blocks fetch) |
| `genieChatVisual/src/contextBuilder.ts` | Power BI DataView → Genie context string, PII redaction |
| `genieChatVisual/src/visualHelpers.ts` | `buildInsightsStagePrompts` (6 stages), formatting helpers |
| `genieChatVisual/src/settings.ts` | Format-pane settings model (connection, security, instructions, insights, theme, KB, multi-space) |
| `genieChatVisual/capabilities.json` | Data roles, WebAccess allowlist, format-pane objects |
| `proxy/server.js` | Express proxy — CORS bypass, auth routing, rate limiting, feedback log |
| `proxy/config.example.json` | Profile template (`proxy/config.json` is gitignored — real creds) |

## Canonical run sequence (must pass before every commit)

```powershell
# Use the automated build script (sets Node 20, runs lint/tsc, packages pbiviz)
.\build.ps1

# Test the Proxy
cd D:\Working_Folder\Projects\DwD_AI_Assistant_for_PBI\proxy
npm test

# Run Smoke Tests
cd D:\Working_Folder\Projects\DwD_AI_Assistant_for_PBI
pwsh -NoProfile -File .\scripts\smoke-full.ps1
pwsh -NoProfile -File .\scripts\smoke-rls-ols.ps1
```

After `.\build.ps1` completes, deploy to the single PBIP sandbox by extracting the `.pbiviz` zip and copying `package.json` + `resources/*.pbiviz.json` into:
- `PBI/DwD_PBI_Demo.Report/CustomVisuals/genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5/`

> Per Session 50 (`12ad787` "Demo PBIP simplified to pg_genie_single + pg_supervisor"), the older `SampleSuperStoreAnalysis.Report/` and `SampleSuperStoreHSE.Report/` sandboxes were retired. Only `PBI/DwD_PBI_Demo.Report/` is active.

## Tripwires

**Operational setup belongs in the in-visual Setup tab**
The agreed direction is to keep the Power BI format pane focused on presentation: Appearance, Header & Layout, UI scale/compact mode, and a setup-access toggle. Connection/runtime/admin settings should move to a Setup tab inside the existing status/developer modal, opened from the Connected/status capsule when enabled.

**Node 18–22 supported; Node 24+ crashes pbiviz**
`powerbi-visuals-tools` 7.x declares `engines.node: ">=18.0.0"` and crashes on Node 24+ at `WebPackWrap.configureAPIVersion`. Node 18, 20, and 22 all work; Node 22 is **not** broken (earlier claims were over-generalisations). Project pin: Node 20.19.1 portable at `C:\Users\rajes\AppData\Local\node20`. `genieChatVisual/package.json` declares `"engines": { "node": ">=18 <23" }` and `build.ps1` refuses Node 23+ outright.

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

- `vitest`: 714 tests (Session 52, 2026-05-01 — Codex Review #2 close)
- `jest` (proxy): 112 tests
- Smoke: `smoke-full.ps1` 10/10 · `smoke-rls-ols.ps1` 4/4

> Session 53 (2026-05-02) shipped only a build unblock + doc consolidation — full suite was not re-run. Run [`scripts/release-check.ps1`](scripts/release-check.ps1) before any release-tagged commit.
