# DwD AI Assistant for PBI — Claude Code Guide

## AI Onboarding (read first — applies to every LLM)

**Entry point:** at the very start of every session, run:

```bash
python scripts/llm_onboard.py --terse
```

This prints, in one sweep:
- Crash recovery context if the prior session didn't wrap up (git status, files changed since prior HEAD, latest HANDOVER block, IN PROGRESS tracker items).
- The canonical docs after the May 2026 consolidation: `CLAUDE.md`, `README.md`, and every `docs/*.md`. The active set is now ~14 files instead of 39 — see [`docs/INDEX.md`](docs/INDEX.md) for the full audience-routed map. The previously-separate root files `AGENDA.md`, `HANDOVER.md`, `SOLUTION_BLUEPRINT_V1.md`, and `databricks_genie_formatting_prompt.md` were merged/relocated into `docs/ROADMAP.md`, `docs/HANDOVER.md`, and `docs/AUTHOR_GUIDE.md` respectively.
- The full auto-memory directory (Claude Code per-project memory — what was learned across sessions).
- The last 40 lines of each proxy log (`proxy.out.log`, `proxy.err.log`, `feedback.log`).
- The last 20 git commits.

Mode flags: `--terse` (40-line caps per file), `--no-memory`, `--no-logs`, `--no-git`, `--paths-only`, `--goal "..."`.

**Canonical docs after May 2026 consolidation (read these first):**
1. [`README.md`](README.md) — front door, quick start, links
2. [`CLAUDE.md`](CLAUDE.md) — this file (LLM session rules)
3. [`docs/INDEX.md`](docs/INDEX.md) — master navigator, audience-routed
4. [`docs/AUTHOR_GUIDE.md`](docs/AUTHOR_GUIDE.md) — operational combined doc (10 parts)
5. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — system topology + analytics knowledge base
6. [`docs/ROADMAP.md`](docs/ROADMAP.md) — agenda + blueprint + wave specs + UX/narrative audits
7. [`docs/HANDOVER.md`](docs/HANDOVER.md) — chronological session log (LIFO; relocated from root)
8. [`docs/RELEASE.md`](docs/RELEASE.md) — release checklist + cumulative notes
9. [`docs/CONTINUITY.md`](docs/CONTINUITY.md) — feedback tracker + stale-code + project memory + Copilot bootstrap
10. [`docs/MASTER_GUIDE.md`](docs/MASTER_GUIDE.md) — forum-facing executive narrative (snapshot)
11. [`docs/SECURITY_REVIEW.md`](docs/SECURITY_REVIEW.md) — standalone security audit
12. [`docs/QUALITY_METHODOLOGY.md`](docs/QUALITY_METHODOLOGY.md) — honest statement of what we measure
13. [`docs/ANALYTICS_DOMAIN_TAXONOMY.md`](docs/ANALYTICS_DOMAIN_TAXONOMY.md) — research bibliography (kept separate)
14. [`docs/INSIGHTS_SECTION_TAXONOMY.md`](docs/INSIGHTS_SECTION_TAXONOMY.md) — research bibliography (kept separate)

**Exit point:** before ending any meaningful work, run:

```bash
python scripts/llm_wrapup.py --note "one-line summary of what shipped"
```

The wrap-up script verifies `docs/HANDOVER.md` was touched this session (and `docs/CONTINUITY.md` Part 1 — the feedback tracker — if code changed), then marks `.dwd-session.state.json` complete. If checks fail, the script refuses to mark the session complete — the next session will then see it as crashed and pick up the in-flight context. Use `--force` only when you're knowingly skipping a doc update.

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

## Tripwires from Waves 22–30 (Sessions 56–62)

These are load-bearing constraints introduced by recent waves. Re-read the originating commit before changing any of them.

**Wave 22 — runtime-scope sanitization is the prompt-injection moat**
Section C custom-instruction inputs (forbidden tables, security context, custom prompts) flow through a sanitization pipeline that strips control characters, neutralizes quotes/newlines, blocks DML keywords (`DROP|DELETE|UPDATE|INSERT|TRUNCATE|ALTER|GRANT|REVOKE`), and escapes template variables. Tests live in [genieChatVisual/tests/security.test.ts](genieChatVisual/tests/security.test.ts). Do not relax the regex — it is the only barrier between user-supplied YAML/text and the Genie prompt.

**Wave 25 — visual.tsx dynamic imports rely on `tsconfig.module=esnext`**
The Compare-mode and supervisor-mode panels are lazy-loaded via `import("./...")`. Switching tsconfig back to CommonJS will silently inline the modules and bloat the .pbiviz past the 350 KB cap.

**Wave 27 — insights cache fingerprint key ordering is locked**
Cache key is `${spaceId}|${stageHash}|${schemaHash}|${themeIndependent}`. Reordering breaks every existing localStorage entry (no migration). If you add a new component, append at the end and bump the version prefix in [feature_insights_cache.md](C:\Users\rajes\.claude\projects\d--Working-Folder-Projects-DwD-AI-Assistant-for-PBI\memory\feature_insights_cache.md).

**Wave 28 — proxy CORS headers must include X-Request-Id**
Cross-system tracing depends on the visual generating an `X-Request-Id` and the proxy echoing it in `Access-Control-Expose-Headers`. Removing it silently breaks log correlation across visual / proxy / Databricks.

**Wave 29 — i18n locale formatters are server-injected**
Number/date formatting uses `Intl.NumberFormat` / `Intl.DateTimeFormat` with locale derived from the proxy's interpolation pass, not browser `navigator.language`. Tests assume the proxy is reachable; smoke-rls-ols.ps1 is the canonical check.

**Wave 30 — Header presentation has two independent toggles**
`showHeader` (visibility of the entire header strip) and `headerIconStyle` (6-option SVG picker, default `chat+sparkle`) are independent in [genieChatVisual/src/settings.ts](genieChatVisual/src/settings.ts). When `showHeader=false` the icon picker is rendered inert (still saves but invisible). Don't conflate them.

**Direct mode error mapping is intentionally redacted**
[genieChatVisual/src/genie.ts](genieChatVisual/src/genie.ts) `mapDirectStatusToMessage()` maps Databricks REST errors to friendly user-facing strings (Wave 30 cycle 4). Raw error bodies are NOT propagated — they may carry PII or token fragments. If you need diagnostics, log to console; never to the chat bubble.

## Connection modes

1. **Direct** — PAT auth straight to Databricks Genie REST API
2. **Proxy** — local Express proxy at `127.0.0.1:8787` (CORS bypass + profile routing)
3. **Gateway (MCP)** — Databricks AI Gateway
4. **Azure OpenAI** — Azure OpenAI endpoint
5. **AWS Bedrock** — Bedrock Knowledge Base

## Test counts (last passing run)

- `vitest`: 741 tests (Session 53 close, 2026-05-02 — re-run after build unblock + doc consolidation)
- `jest` (proxy): 112 tests
- Smoke: `smoke-full.ps1` 10/10 · `smoke-rls-ols.ps1` 4/4 (last run Session 52)
- `.pbiviz`: 288.7 KB (under 350 KB cap)
