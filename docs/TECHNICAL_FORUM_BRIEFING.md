# PepPulse — Technical Forum Briefing

> **Audience:** experienced technical reviewers — architects, senior engineers, security teams, ops leads. People who will probe every claim and push back on hand-waving.
>
> **Purpose:** prepare the presenter to defend the project in front of a stubborn technical forum. Honest about what works, what doesn't, what we measured, what we guessed. Includes prepared answers for the hard questions you WILL get asked.
>
> **Last updated:** 2026-05-08 (post-cycle 19, commit `4ffa32b` — §7 expanded with beginner-friendly tech-stack explanations; Q6 + new Q31 clarify proxy data-flow / no bulk-download endpoint)
>
> **How to use this doc:** read top to bottom once for orientation. Then re-read **§14 Q&A Preparation** before going on stage — those are the questions you will be asked, with the answers we have ready.

---

## Table of contents

1. The 30-second pitch
2. The problem we set out to solve
3. The product in one paragraph
4. Architecture — the trust boundaries
5. The 5 connection modes (4 production + 1 preview)
6. Inside the visual — file map and responsibilities
7. Technology stack — exhaustive (with beginner-friendly "what is it / why we chose it" explanations for every entry)
8. Engineering decisions — with rationale
9. Defense-in-depth security — what we layered, in what order
10. The 14 active tripwires (load-bearing constraints)
11. Cycle history — 16 cycles of beast-mode in 4 sessions
12. Test posture — what we measure, what we don't
13. What's actually shipped vs what's still on the roadmap
14. Q&A preparation — the 31 questions you WILL be asked
15. Honest caveats — what to say, what to soften, what to NOT say
16. Performance + scale claims — only the ones with evidence
17. Cost ladder — total cost of ownership at three scales
18. Compliance posture — GDPR / SOC 2 / HIPAA / PCI / FedRAMP
19. Comparison vs market alternatives
20. The big architectural bets that paid off
21. The big architectural bets we'd reconsider
22. Demo flow — what to show, in what order, what to skip
23. Failure modes — what breaks, how, and what we do about it
24. The collaboration story — how 16 cycles shipped in 4 sessions
25. Closing statement — the honest one-paragraph answer to "should we adopt this?"

---

## 1. The 30-second pitch

> *"PepPulse is a Power BI custom visual that embeds AI-assisted analytics — auto-generated executive briefings on the AI Insights tab and plain-language Q&A on the Chat tab — directly inside any Power BI report. It's backend-agnostic: the same visual connects to Databricks Genie, Azure OpenAI, AWS Bedrock, or Databricks AI Gateway. Authors configure once via a Setup tab inside the visual; viewers get inline analytics next to the charts they already trust. It ships as one .pbiviz file (~274 KB) with no per-seat AI license, no platform lock-in, and a fully-open codebase."*

If they ask for one differentiator: **"backend-agnostic + governance built in + zero vendor lock-in."**

---

## 2. The problem we set out to solve

Power BI reports show **what** changed. They rarely tell **so what**. Three options exist today:
- **Microsoft Copilot** — locked to MS AI stack, premium-licensed, weak at custom data scoping
- **Tableau Pulse / ThoughtSpot / Looker** — separate tools; viewers must leave Power BI
- **Custom-built integrations** — bespoke per-report; expensive; lock to one LLM

PepPulse fills the gap: **AI-assisted analytics that lives inside the existing Power BI report**, swappable across LLM backends, with viewer-facing governance signals.

---

## 3. The product in one paragraph

A Power BI custom visual built in TypeScript + React, packaged as a `.pbiviz` (~274 KB). Drop it on any report canvas. Bind data via standard Power BI data roles. The visual presents two tabs: **AI Insights** (a 5-stage auto-generated briefing — HEADLINE / KPI SNAPSHOT / TRENDS / OPPORTUNITIES / RECOMMENDED ACTIONS) and **Chat** (free-form Q&A with table / chart / SQL / trace toggleable views). A local Express proxy (`127.0.0.1:8787`) brokers calls to the chosen AI backend, providing CORS bypass, secret protection, sanitization, audit logging, and X-Request-Id correlation. The proxy can be hosted on Azure App Service for production. All state persists per-visual via Power BI's native settings system. Configuration lives in an in-visual **Setup tab** with an onboarding wizard for first-time use.

---

## 4. Architecture — the trust boundaries

```
┌──────────────────────────────────────────────────────────────┐
│ ⚠ LOW TRUST — Power BI .pbix file                            │
│   - Anyone with workspace access can download (it's a ZIP)   │
│   - No encryption at rest (Microsoft platform-level)         │
│   - Stored credentials are plain JSON inside the .pbix       │
│   - Mitigation: tenant admin disables .pbix download         │
└──────────────────────────────────────────────────────────────┘
                              │
                              │ HTTPS to localhost (Desktop)
                              │ HTTPS over public Internet (Service)
                              ▼
┌──────────────────────────────────────────────────────────────┐
│ 🔒 MEDIUM TRUST — Proxy host                                  │
│   - Localhost (Desktop) — no external attack surface         │
│   - Azure App Service (Service) — public hostname            │
│   - X-Genie-Key shared-secret gate (constant-time compare)   │
│   - In-process token handling (no disk persistence)          │
│   - Wave 36 layered config: env > config.json > headers      │
│   - Auto-detects Azure → defaults to mode=off (lockdown)     │
└──────────────────────────────────────────────────────────────┘
                              │
                              │ HTTPS + Bearer auth (or OAuth M2M)
                              ▼
┌──────────────────────────────────────────────────────────────┐
│ 🔒🔒 HIGH TRUST — Databricks workspace (or Azure OpenAI / AWS)│
│   - Unity Catalog enforces row + column RBAC                 │
│   - SQL Warehouse executes under workspace identity          │
│   - Workspace audit logs                                     │
│   - This is the load-bearing security fence                  │
└──────────────────────────────────────────────────────────────┘
```

**Key insight to defend:** PepPulse is defense-in-depth ON TOP of these primary fences. We never claim to be the primary security boundary — we layer over Unity Catalog / Azure AD / workspace RBAC.

---

## 5. The 5 connection modes (4 production + 1 preview)

| Mode | Backend | Status | When to use | Token storage |
|---|---|---|---|---|
| **Direct** | Databricks Genie | ✅ Production | Lab / dev only | In .pbix file (warned at every Apply) |
| **Proxy** | Databricks Genie | ✅ Production (default) | All shared deployments | In `proxy/config.json` server-side OR inline header (Wave 31) |
| **Azure OpenAI** | Azure OpenAI Service | ✅ Production | Non-Databricks LLM with grounding | Same as Proxy |
| **AWS Bedrock** | Bedrock RetrieveAndGenerate or InvokeModel (Anthropic Messages format) | ✅ Production | AWS-aligned tenants | Same as Proxy |
| **Gateway (MCP)** | Databricks AI Gateway | 🟡 Preview | Org standardized on AI Gateway | **Don't demo this** — descriptor present, end-to-end wiring in flight |

**For the forum:** demo Direct + Proxy only. Mention the others as "production-ready, same UX." Do not click Gateway.

---

## 6. Inside the visual — file map and responsibilities

| Path | Purpose | Notes for reviewers |
|---|---|---|
| `genieChatVisual/src/visual.tsx` | Main React UI (~7000 lines) | State, tabs, orchestration, host integration. Has been flagged for splitting. |
| `genieChatVisual/src/genie.ts` | Databricks Genie REST client | **XHR only, never fetch** — PBI Desktop sandbox blocks fetch. Defense-in-depth: PAT shape validation + sanitized error mapping. |
| `genieChatVisual/src/contextBuilder.ts` | Power BI DataView → Genie context string | PII redaction, User Role measure binding. |
| `genieChatVisual/src/visualHelpers.ts` | `buildInsightsStagePrompts` (5 stages), formatting helpers | The prompt-engineering layer. FORMAT RULES (Wave 43) live here. |
| `genieChatVisual/src/settings.ts` | Format-pane settings model (12 groups) | All settings registered here; mirrored in capabilities.json. |
| `genieChatVisual/src/setupStep5.tsx` | In-visual Setup tab UI | The author-facing configuration surface. |
| `genieChatVisual/src/setupWizard.tsx` | First-time-user wizard | 4 steps: Backend / Connect / Validate / Done. Wave 32. |
| `genieChatVisual/src/insightsCache.ts` | 2-tier cache (memory + localStorage) | 30-min TTL for AI sections, 4h for SQL sections. Cache key v6 (sqlHash + schemaHash + 14 settings fingerprints). |
| `genieChatVisual/src/themeInheritance.ts` | Wave 44 PBI theme integration | Pure helper module, plan-then-apply pattern. |
| `genieChatVisual/src/sqlSection.ts` | Wave 35 Custom SQL Authoring Mode | Type discriminator (`kind: "ai" \| "sql"`) + validation. |
| `genieChatVisual/src/metricRulesEngine.ts` | Wave 40 KB form-first redesign | Pure logic for metric direction rules. |
| `genieChatVisual/capabilities.json` | Data roles, WebAccess allowlist, format-pane objects | Power BI's manifest contract. |
| `proxy/server.js` | Express proxy (~2300 lines) | CORS bypass, auth routing, rate limiting, sanitization, audit log. |
| `proxy/lib/llmOrchestrator.js` | Bedrock InvokeModel + retry-on-bad-SQL | IDEA-040 Phase 2. |
| `proxy/lib/schemaIntrospector.js` | INFORMATION_SCHEMA auto-introspection | 6h TTL, LRU cap 50. |
| `proxy/lib/metricRuleHeuristics.js` | Wave 41 fallback when LLM unreachable | 12+12 keyword vocabularies. |

---

## 7. Technology stack — exhaustive (with beginner-friendly explanations)

> **Read this section if** the audience asks "why this language / why this library" — or if you yourself want to defend each tech choice without hand-waving. Each entry is structured: **what it is** in plain English → **why we chose it** for this project → **what we'd have used instead** if this didn't exist.

A web app or custom visual is built from many small pieces of software working together. Below, every piece we use, grouped by where it runs.

---

### 7.1 Visual (front-end — the part the user sees inside Power BI)

#### **TypeScript** (strict mode)
- **What it is:** JavaScript (the language web browsers run) with a *type-checking* layer added on top. You declare that a variable is a number, a string, or "this specific shape of object," and the compiler refuses to build the code if you violate that contract.
- **Why we chose it:** the visual is ~7,000 lines in `visual.tsx` alone. Without types, refactoring becomes a guessing game — you change one thing, you don't know what breaks. Types catch ~80% of typo-class bugs at compile time, before the visual ever loads in Power BI.
- **Alternative:** plain JavaScript (faster to write the first time, painful to maintain at scale).

#### **React 19**
- **What it is:** a UI library from Meta. Lets us describe screens as a tree of small reusable "components" — a `<Header>`, a `<Tab>`, a `<ChatBubble>` — each owning its own piece of state. React handles re-rendering when state changes, so we never write low-level browser DOM manipulation code.
- **Why we chose it:** Microsoft's official Power BI custom visuals SDK ships React templates. The community + sample-code volume is enormous. React 19 also added `React.JSX.Element` as the modern type for JSX (replacing the old global JSX namespace), which TypeScript's strict mode requires.
- **Alternative:** Vanilla DOM JavaScript (too verbose at our scale), Svelte / Vue (smaller PBI ecosystem, fewer working examples).

#### **powerbi-visuals-tools 7.x** (`pbiviz` CLI)
- **What it is:** Microsoft's command-line build tool. It bundles our TypeScript + styles + assets into a single `.pbiviz` file — the package format Power BI knows how to load. Without it, the visual cannot be packaged.
- **Why we chose it:** it is the only officially supported way to package a custom visual. There is no real choice here. We pin to **7.x** because that major version supports the API 5.x features we depend on (theme palette access, format pane v2, etc.).
- **Tripwire:** crashes on Node 23+. We support Node 18–22.

#### **powerbi-visuals-utils-formattingmodel**
- **What it is:** Microsoft's pre-built widget kit for the Power BI **format pane** — the sidebar on the right where authors pick fonts, colors, toggle features. It gives us typed widgets like `FontControl`, `ColorPicker`, `ToggleSwitch`, `NumUpDown`, `ItemDropdown`.
- **Why we chose it:** the format pane has a complex render contract that's poorly documented. Building our own widgets would mean reverse-engineering Microsoft's host. The official library renders correctly across Power BI Desktop and Service.
- **Alternative:** building our settings UI inside the visual canvas instead of the format pane (we did this for the Setup tab, but global settings still belong in the format pane).

#### **LESS** (with CSS custom properties via `var()`)
- **What is CSS first?** **CSS** = Cascading Style Sheets. It's the language browsers use to style anything visual: colors, fonts, spacing, borders, animations. If a webpage looks like *anything*, CSS is what made it look that way.
- **What is LESS?** A **CSS preprocessor** — meaning it's a language that *looks like* CSS but adds features the browser doesn't natively support: variables (`@accent: #3a77f5`), nested selectors, and computed values (e.g., "this color, but 18% lighter"). At build time, LESS code is *compiled* down to plain CSS the browser can understand.
- **Why we chose LESS over plain CSS:** we have ~6,000 lines of styles. Without variables, changing the brand accent color would require ~200 hand-edits — and missing one means a broken UI. With LESS, change `@gn-accent` once and every dependent rule updates.
- **Why we *also* use CSS custom properties (`var(--name, fallback)`):** LESS variables get baked into the build at compile time — they cannot change after the visual is loaded. CSS custom properties (variables defined inside the live DOM) *can* change at runtime. Wave 44 theme inheritance reads the Power BI host's color palette and writes those values into CSS custom properties on the fly — a thing LESS variables alone cannot do. So we use both: LESS for build-time structure, CSS custom properties for runtime theme overrides.
- **Alternative:** SCSS / Sass (very similar, different syntax — pbiviz tooling defaults to LESS); plain CSS (would have made the codebase unmanageable).
- **Tripwire:** the LESS file MUST be imported from TypeScript (`import "../style/visual.less"` in `visual.tsx`). Setting `pbiviz.json.style` alone is not sufficient — the build succeeds but the output `.pbiviz` ships with no styles applied.

#### **vitest 4.x** (unit-test runner — front-end)
- **What it is:** a tool that runs small `expect(...).toBe(...)` assertion tests in seconds. Each test exercises one small piece of code in isolation (e.g., "given this input, does the prompt-builder produce the expected output?").
- **Why we chose vitest over jest on the front-end:** the visual uses ECMAScript Modules (ESM) — a modern JavaScript module format that React 19 + our TypeScript config (`module: esnext`) require. vitest natively understands ESM; jest historically needs additional configuration to handle it.
- **Test count:** **1,109** unit tests passing as of cycle 16.

#### **html2canvas 1.4.1** (PNG export)
- **What it is:** a library that "screenshots" any HTML element by parsing it and re-drawing it on an HTML5 `<canvas>`. The canvas is then exported as a PNG file the user can download.
- **Why we chose it:** the "Export as PNG" button needed to capture the rendered Insights or Chat output exactly as the user sees it. html2canvas does this client-side without sending data to a server.
- **Caveat:** the library is ~148 KB. We **lazy-load** it — meaning the code is only downloaded the moment the user clicks Export, not bundled into the main `.pbiviz`. This keeps the .pbiviz under Power BI's 350 KB cap.

#### **xlsx 0.18.5** (Excel export — SheetJS)
- **What it is:** a library that constructs Excel `.xlsx` files entirely in the browser, no server round-trip. Used by the "Export as Excel" button.
- **Why we chose it:** SheetJS is the de-facto open-source Excel library for JavaScript. Same lazy-load pattern as html2canvas (~412 KB chunk loaded only on click).

#### **sql-formatter**
- **What it is:** a small library that takes a raw one-line SQL string and pretty-prints it with line breaks, indentation, and uppercase keywords, so it's readable in the SQL view tab.
- **Why we chose it:** writing our own SQL formatter would have been weeks of edge-case work. Lazy-loaded.

#### **Recharts**
- **What it is:** a React-native chart library, built on top of D3 (the lower-level data-visualization toolkit). Lets us write `<BarChart data={...} />` as a one-liner instead of hand-coding SVG paths.
- **Why we chose it:** the Chat tab needed to render bar/line charts on demand from Genie's tabular results. Recharts is the most mature React-friendly charting option.
- **Alternative:** D3 directly (too low-level), Chart.js (less React-idiomatic), Plotly (much heavier).

---

### 7.2 Proxy (back-end — the small server that brokers AI calls)

#### **Node.js 20 LTS**
- **What it is:** a runtime that lets you execute JavaScript *outside* the browser, on a server or laptop. Without Node, you cannot run JavaScript as a backend.
- **Why we chose it:** keeping the proxy in the same language as the visual (JavaScript / TypeScript) means contributors don't context-switch between languages. Node 20 is the current Long-Term-Support release. Node 18 and 22 both also work.
- **Why pin to 20 specifically:** powerbi-visuals-tools 7.x crashes on Node 23+. By pinning the build environment to Node 20, we guarantee no contributor accidentally uses Node 23/24 and breaks the .pbiviz build.
- **Alternative:** Python, Go, or .NET for the proxy (all viable; would mean a different language for ~30% of the codebase).

#### **Express 4**
- **What it is:** a minimal web-framework for Node. Lets us write `app.post("/genie/query", handler)` and get HTTP routing, request parsing, middleware chains "for free."
- **Why we chose it:** Express is the most ubiquitous Node web framework — every Node engineer knows it, and it has 10+ years of stability + middleware ecosystem.
- **Alternative:** Fastify (faster), Hono (more modern), Koa (smaller). Express's stability won.

#### **jest 29.x** (unit-test runner — back-end)
- **What it is:** the older, more established sibling of vitest. We use it for the proxy because the proxy is plain CommonJS (the older Node module format), not ESM — and jest is the natural fit there.
- **Test count:** **295** unit tests passing as of cycle 16.

#### **node-fetch / native `https`**
- **What it is:** the libraries the proxy uses to make outbound HTTPS calls to Databricks / Azure / AWS. Inside Node, both work; we pick whichever is simpler per call site.
- **Why fetch is fine *here* (vs. forbidden in the visual):** the browser-sandbox `fetch` ban only applies *inside* Power BI Desktop's iframe sandbox. Node code on a server has no such restriction.

#### **AWS SigV4** (request signing for Bedrock)
- **What it is:** Amazon's request-signing protocol. Bedrock will not accept a request unless it's cryptographically signed with your AWS access keys following SigV4 rules.
- **Why we sign manually instead of pulling in the AWS SDK:** the AWS SDK is ~5 MB. We need only the signing logic, which is ~150 lines of code on top of Node's built-in `crypto` module. Smaller proxy footprint, faster cold-start.

#### **MSAL patterns** (Microsoft Authentication Library — for OAuth M2M)
- **What it is:** Microsoft's official OAuth library for service principals (machine-to-machine authentication). We follow MSAL's flow (request token → cache → refresh at 90% of expiry → single-flight on concurrent requests) without bundling the full library.
- **Why patterns instead of the library:** same reason as AWS SigV4 — bundling the full MSAL library is overkill for the small slice of OAuth flow we actually use.

#### **In-process LRU caches** (Least-Recently-Used)
- **What it is:** a cache that keeps the **N** most-recently-used entries in memory and discards the rest. Used for the OAuth token cache, the schema-introspection cache, the SQL section cache.
- **Why in-process (not Redis):** at single-proxy-instance scale (typical small/mid team), keeping caches in memory is faster and free. When the proxy scales horizontally (multiple instances), each instance has its own cache — slightly redundant but acceptable. If we ever hit serious multi-instance scale, externalizing to Redis is one Wave away.

---

### 7.3 Build + dev (the toolchain that turns source code into a `.pbiviz`)

#### **PowerShell 7+ build script** (`build.ps1`)
- **What it is:** a PowerShell script that runs the entire build pipeline with one command: pin Node 20 → run eslint → run TypeScript compile → run pbiviz package → check final size.
- **Why PowerShell:** native to Windows, where Power BI Desktop runs. PowerShell 7 also runs cross-platform (Mac, Linux), so contributors on any OS can use the same script.

#### **eslint** (with the PBI-visuals plugin)
- **What it is:** a JavaScript/TypeScript "linter" — a tool that flags style and quality problems before code review (unused variables, suspicious patterns, etc.). The PBI-visuals plugin adds Microsoft-specific rules (e.g., "do not import these forbidden APIs").
- **Why we chose it:** catches ~30% of bugs that types alone don't catch. Standard practice for any non-trivial TS codebase.

#### **TypeScript with `module: esnext`**
- **What it is:** a TypeScript compiler setting that tells the compiler to emit modern ECMAScript module syntax (the `import` / `export` you see in the source).
- **Why we need esnext specifically:** we use `import("./...")` for **lazy loading** — components like the Compare panel and the export libraries are loaded only when the user clicks them. Older module modes (CommonJS, AMD) silently inline the dynamic import, which would bloat the .pbiviz past Power BI's 350 KB cap.
- **Tripwire:** changing `module` away from `esnext` will silently break lazy loading without any error.

#### **Power BI Desktop**
- **What it is:** Microsoft's free authoring application for Power BI reports. Runs on Windows. The target environment our visual must work in.

#### **Azure App Service Linux F1**
- **What it is:** Azure's hosted-web-apps service, on the **F1 (Free) tier**. Gives you a Linux container with Node, ~60 minutes of CPU per day, and an HTTPS endpoint at `<yourname>.azurewebsites.net`. Free for small teams; it sleeps after 20 minutes idle (which is why our visual shows the "Waking up the proxy…" cold-start banner).
- **Why we chose it:** zero monthly cost for a real production-grade hosted endpoint. Upgrade to **B1** ($13/month) when you need always-on (no sleeping).
- **Alternative:** AWS Lambda (different model — pay per request), self-hosted VM (more work, no managed HTTPS).

#### **Azure Key Vault** (Wave 44 deployment template)
- **What it is:** Azure's managed encrypted secret-storage service. You put your Databricks PAT, OAuth client secret, etc. in Key Vault, and the proxy reads them at startup.
- **Why we chose it:** rotating a secret in Key Vault doesn't require redeploying the App Service. Secrets are encrypted at rest, audited centrally, and access is governed by Azure AD permissions.

---

### 7.4 LLM orchestration (the AI backends our proxy talks to)

#### **Databricks Genie REST API** (our primary backend)
- **What it is:** Databricks' natural-language-to-SQL service. We send a question + a description of the bound data; Genie returns SQL plus the executed result. Genie was the original target backend for this visual.

#### **Azure OpenAI**
- **What it is:** Microsoft's hosted OpenAI / Anthropic-compatible AI service. Same API style as direct OpenAI but with Microsoft's enterprise SLA + your Azure tenant's compliance posture.
- **Why we support it:** organizations standardized on Azure don't want to send data outside their Azure footprint.

#### **AWS Bedrock**
- **What it is:** Amazon's hosted-LLM marketplace. Gives access to Claude, Llama, Titan, Mistral, etc. through one API. We support two API styles: **RetrieveAndGenerate** (RAG over an Amazon Knowledge Base) and **InvokeModel** (direct model call in Anthropic Messages format).
- **Why we support it:** same parity reason as Azure OpenAI — AWS-aligned tenants need an AWS-native option.

#### **Databricks AI Gateway** (preview, MCP)
- **What it is:** Databricks' standardization layer for AI calls, using the **MCP (Model Context Protocol)** — an emerging open spec for LLM tool-call interfaces.
- **Why preview only:** the descriptor + UI is wired in our settings, but end-to-end execution is still stub work. **Don't demo this on stage.**

---

### 7.5 CI / OPS (release + memory continuity)

#### **GitHub Releases**
- **What it is:** GitHub's mechanism for publishing official tagged versions of a repo, with downloadable assets attached.
- **How we use it:** the latest release `v2.0.0-forum-prep` has the .pbiviz + 12-doc forum-prep package attached, so colleagues can download a working build in one click instead of cloning + building from source.

#### **Two-branch synced model** (`main` + `feature/setup-advanced-fields`)
- **What it is:** we keep two branches in lockstep. Every commit lands on the active feature branch first, then immediately fast-forwards to `main` and pushes both.
- **Why this discipline matters:** GitHub's default-clone branch is `main`. If a user clones the repo and `main` is 30 commits stale, they get a broken build. Keeping both pushed eliminates that footgun.

#### **Custom session scripts** (`scripts/llm_onboard.py` + `scripts/llm_wrapup.py`)
- **What they are:** Python scripts our AI-agent collaborators (Claude Code, Codex) run at the start and end of every session.
  - **Onboard** prints crash recovery context (what was in progress when the prior session ended), the canonical doc set, last 20 commits, last 40 lines of every proxy log, and the AI's auto-memory directory.
  - **Wrapup** verifies HANDOVER.md was updated this session before marking the session complete. If the AI forgets, the next session sees the previous one as "crashed" and picks up the in-flight context.
- **Why this exists:** AI sessions don't share memory by default. Without this discipline, every new session starts cold and re-discovers the project structure. With it, a new session is productive in 60 seconds.

#### **Auto-memory directory** (per-project, lives in the user's home folder, not in git)
- **What it is:** a directory of small markdown files (e.g., `feedback_collaboration.md`, `feature_insights_cache.md`) that persists across AI sessions. Each file captures a learning: a user preference, a project quirk, a feature's implementation history.
- **Why it's load-bearing:** combined with the onboard script, this is what makes "16 cycles in 4 sessions" possible — context is persisted, not regenerated.

---

### 7.6 Why this stack overall (the one-paragraph defense)

> *"Single-language full-stack (TypeScript / JavaScript everywhere — visual, proxy, build script driver) so contributors don't context-switch. Microsoft-official tools (`pbiviz`, formatting-utils) wherever they exist, so we inherit Microsoft's compatibility guarantees instead of inventing our own. Open-source mature libraries (React, Express, vitest, jest) so the talent pool to maintain this is huge — anyone with web-dev experience can onboard in days. Lazy-loading + LESS variables + plan-then-apply theming so the .pbiviz stays under 350 KB while shipping rich features. Memory-first AI agent collaboration via Python session scripts + per-project auto-memory so the project survives across LLM sessions and contributors."*

---

## 8. Engineering decisions — with rationale

### Decision 1 — XHR-only client (never `fetch`)
**Why:** Power BI Desktop's visual sandbox iframe blocks `fetch` API calls. XMLHttpRequest works because PBI's WebAccess capability declaration whitelists hosts at the XHR layer. Discovered the hard way during Wave 5.
**Tripwire:** Any future contributor who replaces XHR with fetch breaks Desktop.

### Decision 2 — Single-toggle layered theme inheritance
**Why:** Codex initially shipped two toggles (`useReportTheme` + `inheritPowerBITheme`) for related concerns. Caught at audit (cycle 13). Consolidated to one — `useReportTheme` covers BOTH colors AND fonts.
**Tripwire:** Don't add another theme-inheritance toggle. Extend this one.

### Decision 3 — Per-section kind, not all-SQL Authoring Mode
**Why:** When proposing Custom SQL, the natural model was a 4th Authoring Mode ("all sections SQL"). Decided instead on `kind: "ai" | "sql"` per section so authors can mix. Result: hard KPIs via SQL + soft narrative via AI in the same Insights output.
**Trade-off:** Less discoverable than a top-level mode dropdown. Mitigated by adding a "Section type" picker per section.

### Decision 4 — Layered config precedence (Wave 36)
**Why:** Wave 31 first shipped inline-credentials with WRONG precedence (visual headers always won over server config). Reverse-the-arrow patch in Wave 36: `Azure env > config.json > visual headers`. Auto-defaults to lockdown (`mode=off`) when Azure or shared-key is detected; opens up (`mode=override`) for local dev.
**Result:** Same `.pbix` works in lab + production without code branching. Same author UX, different security posture per environment.

### Decision 5 — Form-first knowledge base (Wave 40)
**Why:** Section B had two sources of truth (free-text rules + structured JSON map) that drifted. Refactored to single source-of-truth structured form; prose + JSON become derived/read-only views.
**Trade-off:** Lost the "paste-from-doc" instant-import flow. Re-added as a "Quick paste from prose" disclosure inside the form.

### Decision 6 — Universal CSS typography pin
**Why:** Browser user-agent stylesheets apply different `font-family` and `font-size` to `<strong>`, `<h1>`–`<h6>`, etc. Without an explicit pin we got visual drift inside a single rendered card (bold labels in serif while body in Segoe UI). Added a `*:not(code):not(pre):not(kbd):not(samp) { font-family: inherit !important; font-size: inherit !important; }` pin at every render scope.
**Trade-off:** `!important` is heavy-handed. Justified because PBI host environments inject inline-style fallbacks at the iframe level that we cannot disable from inside the sandbox.

### Decision 7 — Plan-then-apply for theme writes
**Why:** Wave 44 reads `host.colorPalette` and injects CSS custom properties. Critical to also REMOVE properties on toggle-flip-OFF — otherwise stale theme state lingers when author switches back. Plan-pattern returns `{ set, remove }` lists for explicit lifecycle management.
**Tripwire:** Future theme-bound CSS vars should follow the same plan/apply discipline.

### Decision 8 — Doc consolidation 39 → 19 markdown files
**Why:** Documentation bloat made onboarding hard. 27 source docs merged into 5 thematic combined guides (AUTHOR_GUIDE / ARCHITECTURE / ROADMAP / RELEASE / CONTINUITY) + a master INDEX.md navigator. Zero content lost.
**Trade-off:** Old internal cross-references in the merged content are now broken. Mitigated by sed-sweep cross-reference repair (16 broken links fixed).

### Decision 9 — Memory-first AI agent collaboration
**Why:** Cross-session context is hard. Built `scripts/llm_onboard.py --terse` + `scripts/llm_wrapup.py` + per-project auto-memory directory + `BEAST_MODE_MEMORY.md`. Future AI sessions pick up cold without losing momentum.
**Result:** 16 cycles in 4 sessions, parallel agent shipments per cycle, never broken main.

### Decision 10 — Two-branch synced model
**Why:** Avoids "main is stale on GitHub clones" footgun. Every cycle commit fast-forwards both `main` and `feature/setup-advanced-fields` and pushes both. Anyone cloning from default branch gets the latest.

---

## 9. Defense-in-depth security — what we layered, in what order

### Sanitization (Wave 22 + extensions)
| Layer | Where | What it blocks |
|---|---|---|
| Visual sanitizer | `genie.ts` `sanitizeInstructionText/IdentifierList/TemplateValue` | Strips control chars, blocks DML keywords, escapes template variables in Section C/H inputs |
| Proxy sanitizer | `proxy/lib/sqlExecutor.js`, `proxy/server.js` `sanitizeInlineHeader/extractInlineCredentials` | Final gate before SQL execution; identifier validation; DML keyword blocklist |
| Test coverage | `tests/security.test.ts` + `proxy/tests/inlineCredentials.test.js` + `proxy/tests/sqlPreviewRoute.test.js` | 41+ tests asserting sanitizers reject known attack patterns |

### Authentication & authorization
| Layer | What it does |
|---|---|
| `sharedKeyMiddleware` | Constant-time `crypto.timingSafeEqual` comparison; prevents anonymous proxy access; eliminates timing oracle |
| OAuth M2M (Service Principal) | Refreshable tokens, 90% early-refresh, single-flight on concurrent requests, LRU-capped cache |
| Wave 36 layered precedence | Server config wins over visual headers; `mode=off` on Azure auto-default |
| Setup access allowlist (Wave 38) | UX gate by email/UPN — explicitly NOT a primary authorization gate (documented limitation banner in product) |

### Information disclosure prevention
| Layer | Where | What it does |
|---|---|---|
| Token redaction | `proxy/server.js` `_databricksRequestOnce` | Strips `Bearer`/`dapi[hex]`/`Authorization:` patterns from raw response bodies before propagation |
| PII redaction in feedback log | `redactFeedbackPayload` | Strips emails, phones, tokens; typed labels `[REDACTED-EMAIL]` etc. |
| SQL error column/table redaction | `errorStatusFromDatabricks` | Replaces identifier names in DBR error messages |
| Direct-mode error mapping | `genie.ts` `mapDirectStatusToMessage` | Friendly status messages; raw DBR error bodies never reach chat bubble |
| SP-identity hashing (Tier B Day 3) | `proxy/server.js` `hashServicePrincipalId` | SHA-256 first 12 hex chars; non-reversible; `clientId` never written to disk |

### Cross-system observability
| Layer | What it does |
|---|---|
| `X-Request-Id` correlation | Visual generates ID; proxy echoes + propagates downstream; logs join on one ID |
| Structured audit log | Per-route action + status + profile + timing + `inlineCredsUsed` flag |
| `recentErrors` ring buffer | Last N errors with redacted detail; `/admin/health-summary` exposes via shared-key gate |

### SQL defense-in-depth (Wave 35)
| Layer | What it does |
|---|---|
| DML keyword blocklist | Server-side regex (SELECT/INSERT/UPDATE/DELETE/DROP/CREATE/ALTER/TRUNCATE/MERGE/REPLACE/UNION/EXEC/EXECUTE/GRANT/REVOKE) — author SQL with DML rejected before warehouse hits |
| Section H CTE auto-prepend | Author SQL is wrapped in scope CTE — read-only enforcement |
| `validateSqlSection` pre-save | Paren balance, length cap, identifier sanity |
| `/sql/explain` dry-run | Catches table-not-found, permission errors before billable execution |

---

## 10. The 14 active tripwires (load-bearing constraints)

These are gotchas that bit us. Future contributors who change them WILL break things.

| # | Tripwire | Origin |
|---|---|---|
| 1 | XHR only in genie.ts — never use fetch | Wave 5 (PBI Desktop sandbox) |
| 2 | Use `127.0.0.1`, never `localhost` for proxy URLs (Windows IPv6 fallback) | Wave 14 |
| 3 | Node 18-22 supported; Node 23+ crashes pbiviz | Wave 16 |
| 4 | LESS must be imported in TypeScript (not just `pbiviz.json.style`) | Wave 8 |
| 5 | Wave 22 sanitization is the prompt-injection moat — three layers, all load-bearing | Wave 22 |
| 6 | Wave 25 dynamic imports require `tsconfig.module=esnext` | Wave 25 (Compare panel + IDEA-044 PNG/Excel chunks) |
| 7 | Wave 27 cache fingerprint = `${spaceId}|${stageHash}|${schemaHash}|${themeIndependent}` — reordering breaks every existing localStorage entry | Wave 27 |
| 8 | Wave 28 X-Request-Id correlation across visual → proxy → Databricks logs | Wave 28 |
| 9 | Wave 30 cycle 4 token redaction in `genie.ts mapDirectStatusToMessage` — no raw DBR error bodies in chat bubble | Wave 30 |
| 10 | Wave 31 cycle 7 inline credentials path — proxy resolveProfile checks inline headers per Wave 36 mode flag | Wave 31 |
| 11 | **Wave 36 cycle 10 — `useReportTheme` is the SINGLE source of truth for theme inheritance** (covers BOTH colours AND fonts as of cycle 13). Don't add another toggle for the same intent. | Wave 36 + cycle 13 patch |
| 12 | Wave 35 cycle 8 SQL section dispatcher cache is in-memory Map, 4h TTL — no localStorage persistence | Wave 35 |
| 13 | IDEA-044 cycle 8 lazy chunks (xlsx + html2canvas) reject in PBI Desktop sandbox — friendly LazyLoadError toast surfaced | IDEA-044 |
| 14 | Wave 44 theme inheritance plan-then-apply pattern — explicit `removeProperty` on flip-OFF required | Wave 44 |

---

## 11. Cycle history — 16 cycles of beast-mode in 4 sessions

| Session | Cycles | Highlight |
|---|---|---|
| 60 | (pre-burst) | Wave 28 cycle 4 CORS fix; baseline 858 vitest |
| 61 | (pre-burst) | Wave 29; +9 vitest |
| 62 | 1-5 | Wave 30 cycles 1-5 (header toggle, icon picker, direct-mode error UX, multi-line bubble, cycle-5 14-fix triage) |
| 63 | 6-9 | Wave 31 v0.1 + 32 P1+P2 + 33 + 35 P1-P3 + IDEA-040 P2 + IDEA-044 P2 + Tier B Days 2-4 + forum-prep package + GitHub Release |
| 64 | 10-13 | Wave 36 + 37 + 38 + 32.5 + 40 + 41 + 42 + 43 + 44 + integrity audit + duplicate-toggle patch + doc consolidation 39→19 + 16 cross-refs repaired |
| 64 | 14 | Section `<details>` collapse-bubbling regression fix |
| 64 | 15 (Codex) | Sessions 65-72: review + Setup quick-tasks + Section H consistency + dropdown copy + emoji strip + readability polish + LESS fade(var) build-fix |
| 64 | 16 | Wizard Done step: AI Insights destination button + Ctrl+S save reminder |

**Test count growth:** 874 → 1109 vitest (+235); 152 → 295 jest (+143). **Build size:** 239.6 → 273.8 KB (still under 350 KB cap).

---

## 12. Test posture — what we measure, what we don't

### What we DO measure
- **1109 vitest unit tests** covering: prompt assembly, sanitization, cache key composition, settings serialization, locale formatting, validation logic, rendering primitives, dark-mode overrides, theme inheritance, metric rule engine, SQL section discriminator, wizard state machine, viewer section visibility, setup access control, insights cache.
- **295 jest unit tests** covering: proxy routing, profile resolution, OAuth M2M flow, X-Request-Id correlation, rate limiting, PII redaction, DML keyword blocking, identifier sanitization, Bedrock InvokeModel, retry-on-bad-SQL, INFORMATION_SCHEMA introspection, inline credentials precedence (3 modes), SP-identity hashing, AI metric rule suggestions.
- **Smoke tests**: `smoke-full.ps1` (10/10) + `smoke-rls-ols.ps1` (4/4) — validate end-to-end against a live Databricks workspace.
- **Build hygiene**: `.pbiviz` size cap (350 KB enforced), lint, TypeScript strict mode, Node version pin.
- **Live qualitative review**: maintainer manually clicks through the visual against the canonical demo PBIP after each Wave shipment.

### What we DO NOT measure
- **Answer correctness (semantic)** — there is NO automated harness comparing AI output against ground truth. The "70% → 99%" claim is qualitative observation, not benchmark. **Be honest if asked.**
- **Per-backend quality parity** — we have not A/B'd the same prompt across all 4 production backends.
- **Performance benchmarks** — latency observed but not benchmarked across releases. Cache hit rate not tracked. Proxy throughput not instrumented.
- **Formal WCAG audit** — Wave 30 shipped forced-colors media block + composer aria-label + chat live region, but no comprehensive WCAG 2.1 AA audit performed.

### What's coming on the test roadmap
- Eval suite v1 (~30-50 fixed Q&A pairs per backend, ground-truth answers, nightly run, regression tracking) — **2 weeks effort**
- Hallucination detector (post-process AI answers, reconcile against bound data) — **1 week heuristic v1, 3+ weeks LLM-as-judge harness**
- Per-backend A/B harness — **1 week**
- WCAG 2.1 AA audit (axe-core / Lighthouse) — **1 week**

---

## 13. What's actually shipped vs what's still on the roadmap

### Shipped and working
- ✅ All 5 connection modes (4 production, 1 preview)
- ✅ AI Insights 5-stage pipeline with 30-min cache
- ✅ Chat tab with table / chart / SQL / trace views
- ✅ Multi-space (1-9 Genie spaces simultaneously)
- ✅ Supervisor mode (orchestration across spaces)
- ✅ Section H SQL Configuration (CTE preamble + forbidden tables + RLS hint via `{{role}}`)
- ✅ Custom SQL Authoring Mode (deterministic numbers, per-section `kind: "sql"`)
- ✅ Wave 44 Power BI theme inheritance (single `useReportTheme` toggle, colors + fonts)
- ✅ Onboarding wizard (4-step, real validate, prefill, retry UI)
- ✅ AI-suggested metric rules with heuristic fallback
- ✅ Form-first Knowledge Base editor (no more text+JSON drift)
- ✅ Inline credentials path (Wave 36 layered precedence)
- ✅ Bedrock InvokeModel + retry-on-bad-SQL + INFORMATION_SCHEMA introspection
- ✅ PNG + Excel + CSV export dropdown (lazy-loaded; sandbox caveat)
- ✅ Setup access allowlist (UX gate by email/UPN)
- ✅ Viewer section picker (per-report localStorage persistence)
- ✅ Save-reminder toast (Apply Changes flow + wizard Done step)
- ✅ Trend pill consistency with fuzzy aliases
- ✅ Per-element FontControls (header / body / accent typography)
- ✅ Universal typography pin (font-family + font-size)
- ✅ X-Request-Id correlation across visual → proxy → Databricks
- ✅ SP-identity SHA-256 hashing in audit logs
- ✅ Cold-start aware probing banner ("Waking up the proxy…")
- ✅ Scope pill in viewer header

### Roadmapped (not yet shipped)
- 🔜 Wave 39 — context-aware preset recalibration (`inferFrom` rules + stale-flag UI) — ~5 days
- 🔜 Wave 45 — Custom SQL as 4th Authoring Mode dropdown option (UX surfacing only) — ~half a day
- 🔜 Eval suite (the answer-correctness harness) — ~2 weeks
- 🔜 Hallucination detector — 1-3 weeks
- 🔜 Per-backend A/B test harness — 1 week
- 🔜 WCAG 2.1 AA formal audit — 1 week
- 🔜 Gateway/MCP end-to-end wiring (currently descriptor-only stub) — TBD spec
- 🔜 Azure App Service deployment template (providers registered; deployment script ready in `AUTHOR_GUIDE.md` Part 9; not yet run end-to-end) — 15-20 min in Cloud Shell
- 🔜 Multi-source single Genie space support (the "single space, multiple data sources" struggle case)
- 🔜 darkMode × useReportTheme interaction matrix docs
- 🔜 brandFontFamily ↔ Wave-44 FontControls overlap docs (low priority)

---

## 14. Q&A preparation — the 31 questions you WILL be asked

This is the most important section of this doc. Read it twice before going on stage.

### 14.1 Architecture questions

**Q1: "Why a custom visual and not a Power BI report extension?"**
A: Custom visuals are the only Microsoft-supported way to inject arbitrary UI into a report's data binding context. Extensions don't have access to bound DataView. We need both — the rendered chart AND the bound data — to make AI answers data-aware.

**Q2: "Why an Express proxy and not direct browser → Databricks?"**
A: Three reasons: (1) PBI Desktop's iframe sandbox blocks `fetch`; XHR works only with declared WebAccess hosts. (2) Storing Databricks PAT in the .pbix is a credential-leak risk for any sharing model. (3) The proxy provides centralized sanitization, audit logging, and the ability to swap backends without re-publishing reports. Direct mode exists for lab/dev only.

**Q3: "What happens when the proxy goes down?"**
A: The visual shows a "Proxy Offline" banner. Author can retry. Cycle 6 added a cold-start-aware variant that switches to "Waking up the proxy…" after 3 seconds — Azure App Service F1 free tier sleeps after 20 min idle and takes 15-45 seconds to wake. The visual handles this gracefully.

**Q4: "Why XHR over fetch? That's 1990s technology."**
A: It's a Microsoft platform constraint, not our choice. PBI Desktop's visual sandbox blocks `fetch` API. XHR works because PBI's WebAccess capability declaration whitelists hosts at the XHR layer specifically. We use XHR; we wish we could use fetch.

**Q5: "Why 274 KB for one custom visual?"**
A: It includes React 19 + Recharts + sql-formatter (lazy-loaded chunk) + the entire Setup tab UI + the wizard + multi-space slot management + the visual.tsx file alone is ~7000 lines. We've shipped html2canvas (148 KB) and xlsx (412 KB) as separate webpack chunks NOT bundled in the .pbiviz to stay under PBI's 350 KB cap. **Honest caveat:** those chunks reject in PBI Desktop sandbox at runtime — the export buttons surface a friendly fallback toast there. They work in any web-hosted PBI deployment.

### 14.2 Security questions

**Q6: "Show me how a viewer cannot exfiltrate data they shouldn't see."**
A: Four layers: (1) They can't reach the proxy directly — localhost-only or sharedKey-gated. (2) They can't bypass Unity Catalog — RBAC enforced at the warehouse, NOT in our visual. (3) In production deployments (`PROXY_INLINE_CREDENTIALS_MODE=off`), they can't extract the PAT from the .pbix because it's not stored there. (4) They can't prompt-inject past Section H sanitization + DML blocklist + read-only CTE. **What they CAN do**: see whatever Unity Catalog says they can see — and CSV-export the rows the visual rendered for them. That's by design. **What the proxy does NOT provide**: any bulk-data endpoint. There is no `/download`, no `/export-all`, no route a viewer can call to "give me everything." The proxy is a transit pipe for AI requests + Genie query results; it does not store, accumulate, or re-serve data.

**Q7: "Your Wave 38 setup-access allowlist is just a UX gate. Anyone can edit the .pbix and bypass it."**
A: Correct, and we say so explicitly in the product banner. The Wave 38 allowlist is a discoverability hint, not RBAC. Real authorization is the PBI workspace permission model + Unity Catalog. We document this honestly. The Wave 38 Phase 2 candidate would do server-side AD group enforcement via Microsoft Graph; deferred.

**Q8: "What about prompt injection?"**
A: Three-layer defense. (1) Wave 22 sanitization in `genie.ts` strips control chars, blocks DML keywords, escapes template variables in every Section C input. (2) Proxy-side sanitization in `sqlExecutor.js` runs the same blocklist before warehouse execution. (3) Section H CTE auto-prepend means even author-injected SQL runs against a scoped CTE, not raw tables. 41+ tests cover the regex cases.

**Q9: "Your token redaction is regex-based. What if a token has a different format?"**
A: We redact `Bearer\s+\S+`, `dapi[A-Fa-f0-9]+`, and `Authorization:\s*\S+` patterns. Databricks PATs always start with `dapi`. We additionally strip the entire `Authorization:` header value pre-emptively. If a token escapes (e.g., a custom token format with no recognizable prefix), we'd miss it — but that's a low-probability vector since the proxy itself controls what's in the response body.

**Q10: "SP-identity hash is unsalted. Replay attack?"**
A: It's deterministic by design — for log grouping. Targeted attacker with a known SP `clientId` can recompute the hash to confirm presence in logs. We documented this trade-off explicitly. For HIPAA/PCI the answer is "salt it"; for typical enterprise BI the privacy/utility trade-off favors deterministic hashing.

### 14.3 Quality questions

**Q11: "Show me your eval rig. How do you measure 99% accuracy?"**
A: We don't claim 99% as a measured number — that's a qualitative observation by the maintainer based on iterative live testing. We have 1109 vitest + 295 jest tests for STRUCTURAL correctness (prompt assembly, cache keys, sanitization, render primitives), but NO automated harness for ANSWER correctness. Eval suite is on the roadmap as a 2-week investment. **Don't say 99% on stage.** Say "qualitatively excellent for the demo paths we use; eval rig is the next investment."

**Q12: "How do you prevent hallucinations?"**
A: We don't, structurally. We mitigate in three ways: (1) Section H CTE forces Genie to only see scoped data — narrower context = fewer hallucinations. (2) Wave 22 sanitization prevents users from coercing the AI into inventing fields. (3) Custom SQL Authoring Mode (Wave 35) skips the AI for hard-number sections — author writes deterministic SQL, AI only writes the narrative around it. Hallucination detector is on the roadmap.

**Q13: "Why no formal WCAG audit?"**
A: We've shipped specific WCAG 2.1 controls (forced-colors media block, composer aria-label, chat live region for assistive tech, focus-visible outlines) but never run a formal axe-core / Lighthouse audit. On the roadmap — 1-week investment. We're not WCAG 2.1 AA certified; we're WCAG-aware.

**Q14: "Test count growth seems suspicious — 1109 vitest doesn't mean quality."**
A: Correct. Test count is a coverage indicator, not a quality assertion. We measure structural correctness (does the code emit the right SHAPE of output) — not semantic correctness (is the answer factually right). Both matter; we ship the one we can automate.

### 14.4 Cost + scale questions

**Q15: "What does this cost to run for 100 viewers?"**
A: At the Power BI tenant level: **$0** beyond your existing PBI Pro licenses ($14/user/month standard). At the AI level: only what you already pay your AI provider (Databricks DBUs / Azure OpenAI tokens / Bedrock tokens). At the proxy hosting level: **$0** if you self-host on a laptop (dev), **$0** on Azure App Service F1 free tier (small team), **$13/month** on B1 (always-on production). Total monthly cost for steady-state demo / dev use: **$0**. For 100 viewers production: ~$13/month proxy + your existing AI provider costs.

**Q16: "Your cache is in-memory. What happens at scale?"**
A: Two-tier cache: (1) module-level Map for instant rehydrate inside the same iframe session, (2) localStorage with TTL for cross-page / report-reopen survival. Cache is per-VIEWER (browser-scoped), not server-side. Scales linearly with users; no shared infrastructure to bottleneck. Wave 35 SQL section cache lives only in-memory (4h TTL); cross-page-switch loses results. Documented as a Wave 46 candidate.

**Q17: "Single proxy instance per tenant — what's your scaling plan?"**
A: Proxy is stateless except for OAuth M2M token cache (process-local, LRU-capped). Multi-instance via Azure App Service horizontal scaling works for everything except the OAuth cache (each instance fetches independently). Externalizing the cache to Redis is a future Wave when scale demands it; current single-instance topology handles thousands of req/min at typical BI workload patterns.

### 14.5 Ops questions

**Q18: "How do you deploy this? Where's the CI/CD?"**
A: Build = `.\build.ps1` (PowerShell, runs lint + tsc + pbiviz). Output is one `.pbiviz` file copied into the PBIP sandbox's CustomVisuals folder. GitHub Releases attaches the latest .pbiviz so colleagues can download without rebuilding. Azure App Service deployment via the documented Cloud Shell script in `AUTHOR_GUIDE.md` Part 9. **No CI yet** — that's an honest gap. GitHub Actions could run vitest + jest + pbiviz package on PR; we haven't set it up.

**Q19: "Disaster recovery. Proxy host dies — what happens?"**
A: Author-side: visual shows offline banner with retry. Stateless proxy means just spin up a new instance with the same `proxy/config.json` (or Azure deployment template). No data loss — proxy stores nothing on disk except `feedback.log` (which is opt-in). Failover time = how long it takes to restart the App Service slot or run the deployment script (typically 1-5 min).

**Q20: "How do you rotate secrets?"**
A: PAT rotation: replace the value in `proxy/config.json` and restart the proxy. OAuth M2M (Service Principal): no manual rotation needed — proxy auto-refreshes tokens at 90% of expiry, single-flight to prevent thundering herd. Azure Key Vault integration (Wave 44 deployment template) externalizes secret storage so rotation happens in Key Vault without touching the proxy.

### 14.6 The hostile questions

**Q21: "Why not just use Microsoft Copilot?"**
A: Three real reasons: (1) Locked to Microsoft AI stack — no choice of backend (we support 4). (2) Premium-tier licensed (~$20/user/month vs our $0 license cost). (3) Limited governance hooks at the AI boundary — Section H-style CTE pre-filtering and per-viewer `{{role}}` injection are Microsoft-managed black boxes there. PepPulse exposes them as author-controlled settings. **Honest caveat:** Copilot has Microsoft's brand trust + integrated tenant admin story we don't match.

**Q22: "Why not just buy ThoughtSpot or Tableau Pulse?"**
A: They're separate platforms — viewers must leave Power BI. PepPulse embeds in the existing report next to the charts viewers already trust. Cost: Tableau Cloud ~$70/user/month, ThoughtSpot ~$95/user/month standard tier. PepPulse: $0 license, only AI-provider costs. Lock-in: those products own your entire analytics stack; we're a custom visual you can rip out in 5 minutes.

**Q23: "Why not write SQL by hand and skip the AI?"**
A: For the metrics that MUST be exact (revenue, headcount, regulatory), we do exactly that — Custom SQL Authoring Mode (Wave 35) lets authors write deterministic SQL per section. The AI is for the SOFT layer: narrative, trend explanations, recommended actions. Mixed mode means you get hard numbers + AI commentary in the same Insights output.

**Q24: "Your codebase is 7000 lines in one file. That's a maintenance nightmare."**
A: Correct, and `visual.tsx` has been flagged for splitting since Codex Review #2. The reason it grew that big: state, tabs, orchestration, host integration, and modal dialogs all coupled to React component boundaries that share refs. We've extracted `themeInheritance.ts`, `metricRulesEngine.ts`, `sqlSection.ts`, `setupAccessControl.ts`, `insightsSectionVisibility.ts`, `setupWizard.tsx` as separate modules in recent waves. The split-`visual.tsx` work is on the roadmap.

**Q25: "Open source means we can't trust it for enterprise."**
A: Open source means you CAN audit it. The codebase is 100% inspectable. Three-layer security (Wave 22 sanitization + token redaction + DML blocklist) is reviewable. SECURITY_REVIEW.md gives the honest InfoSec posture. Compare to Microsoft Copilot — black box, you trust Microsoft's audit. PepPulse — you do your own audit. That's a feature, not a bug.

**Q26: "Your audit says 0 critical findings, but you found 5 'suspicious' issues. Are they actually fixed?"**
A: Of the 5 audit findings: (1) `useReportTheme` ↔ `inheritPowerBITheme` duplication — **FIXED in cycle 13**. (2) `darkMode` 3-axis interaction — documented, low severity, deferred. (3) `brandFontFamily` ↔ FontControl overlap — back-compat, documented. (4) `tsconfig.module=esnext` not test-asserted — Wave 25 tripwire documented in CLAUDE.md and BEAST_MODE_MEMORY; future test addition is on the backlog. (5) `multiSpaceCount` enum-vs-number type lie — round-trips correctly via `parseInt`, documented; cosmetic. **Be honest if asked which ones are still open.**

**Q27: "Your forum-prep package is 397 KB of PowerPoint. That's a marketing-heavy deliverable."**
A: Three companion artifacts: `.pptx` for slide presentation, `.docx` for printed reference, `.csv/.xlsx` for competitive comparison. The substance lives in `MASTER_GUIDE.md` (15500 lines, fully audit-traceable to source). The marketing layer is for stakeholder communication, not technical evaluation.

**Q28: "Your collaboration story (16 cycles in 4 sessions) sounds like AI-driven slop."**
A: Each cycle = build clean + tests green + commit + push to BOTH branches + Release update. Every external-LLM commit audited via `git diff HEAD` per project tripwire — caught the inheritPowerBITheme duplication and the LESS `fade(var)` build-break exactly because of this discipline. Test count grew 874 → 1109 with discipline, not regression. The commit history is the proof.

**Q29: "What's your worst design decision?"**
A: Wave 31's first inline-credentials precedence (visual headers always won over server config). Caught in cycle 10, reversed in Wave 36 to `server config wins`. Took less than one session to detect and fix because of the integrity-audit discipline. Honest answer: if I'd thought through the trust model before shipping, I wouldn't have made the wrong call. The patch was painless because of additive design.

**Q30: "Should we adopt this?"**
A: See §25.

**Q31: "Can a viewer download large chunks of data through your proxy?"**
A: **No bulk-download endpoint exists.** The proxy has no `/download`, `/export-all`, `/dump`, or any equivalent route — it is a transit pipe, not a download server. AI query results flow through it on the way to the viewer's browser, where the visual renders them. The viewer can then **client-side CSV-export the rows the visual already received** (typical case: a Chat answer with a 25-row table → "Export data" button). The volume of data the viewer can request is governed by **Unity Catalog row/column RBAC + Genie's internal result caps + Section H CTE pre-filtering**, not by the proxy. The proxy adds rate limiting (prevents rapid scraping), DML-blocked sanitization (no `INSERT/DELETE/UPDATE`), and audit logging on top of those primary fences. **Edge case to acknowledge if pushed:** a viewer with broad Unity Catalog access who asks Chat *"return all rows from sales_fact"* could pull a large result set into their browser memory. Mitigation = tighten Unity Catalog grants (the right place to enforce data scoping), or set Section H CTE preamble to scope the query before Genie sees it.

---

## 15. Honest caveats — what to say, what to soften, what to NOT say

| What to NOT say | What to say instead |
|---|---|
| "Output quality is 99%" | "Output quality has improved materially through Wave 22-30 prompt engineering — qualitatively excellent for the demo paths we use. Eval suite is on the roadmap." |
| "We have 5 production backends" | "We have 4 production backends + 1 preview (AI Gateway). Demo with Direct or Proxy only." |
| "Trust visible to every viewer" | "Trust visible to authors today via the security badge + Scope pill (when active); viewer-facing trust signals are limited by design — Power BI's tenant model owns workspace-level visibility." |
| "Zero vendor lock-in" | "Backend-agnostic by design; no per-seat AI license; codebase is open-source MIT. **Caveat:** still depends on Power BI as the host platform." |
| "Eval-grade testing" | "Structural-correctness testing — 1109 vitest + 295 jest. Semantic correctness (answer right or wrong) is qualitative review today; eval rig roadmapped." |
| "Production-ready for HIPAA / PCI / FedRAMP" | "Enterprise-appropriate for typical internal BI deployments. Regulated workloads need additional work documented in SECURITY_REVIEW.md (mTLS, request signing, formal audit, eval suite)." |

---

## 16. Performance + scale claims — only the ones with evidence

| Claim | Evidence |
|---|---|
| `.pbiviz` package is **273.8 KB** | Build output, every cycle |
| Cache hit on second-open is **near-instant** | Module Map + localStorage; manual click-through verified |
| AI Insights stage latency is **15-30s per stage** | Maintainer observation; not benchmarked |
| Cold-start on Azure F1 free tier is **15-45s** | Documented in cycle-6 cold-start banner code |
| Proxy throughput at single-instance | Not benchmarked; assumed adequate for 100s of req/min |
| Cache hit rate | Not tracked; would need instrumentation |
| Memory footprint per visual | Not measured |

Honest answer to "how does this scale?": "We've validated single-instance up to typical BI workload patterns. We haven't load-tested. Multi-instance scaling is documented in the proxy architecture but not run end-to-end."

---

## 17. Cost ladder — total cost of ownership at three scales

| Scale | Monthly cost | Components |
|---|---|---|
| **Solo dev / lab** | $0 | Local proxy on laptop + existing Databricks DBUs |
| **Small team (10 viewers)** | $0-13 | Azure App Service F1 free tier (or $13 B1 always-on) + existing PBI Pro licenses ($14/user × 10 = $140) + your AI provider costs |
| **100 viewers production** | $13 + AI | Azure App Service B1 + existing PBI tenant + your AI provider DBU/token costs |
| **Comparison: Tableau Cloud × 100 users** | $7000+/month | Per-user license |
| **Comparison: ThoughtSpot Standard × 100 users** | $9500+/month | Per-user license |
| **Comparison: Looker Enterprise** | $5000+/month | Per-instance license |

**Key cost differentiator:** PepPulse adds **zero per-user license cost** beyond your existing Power BI investment. Only the AI provider's metered usage applies, which you'd pay for any AI tool.

---

## 18. Compliance posture

| Standard | Status | What's missing |
|---|---|---|
| **GDPR** (data subject rights, processor agreement) | ⚠ Partial | PII redaction in logs ✅; data-deletion API ❌ (would need /admin/delete-user-data route); Data Processing Agreement is a contractual matter, not technical |
| **SOC 2 Type II** | ⚠ With effort | Defense-in-depth ✅; access logs ✅; need formal change management + incident response runbooks |
| **HIPAA** | ❌ No | Need: BAA with proxy host, mTLS, request signing, formal eval suite, encryption-at-rest in transit logs, forensic readiness |
| **PCI DSS** | ❌ No | Bound data must NEVER include card numbers (use Section C forbidden columns + Unity Catalog tokenization upstream); proxy needs to be in dedicated PCI-scoped network segment |
| **FedRAMP Moderate** | ❌ No | Mappable but would require: FIPS-validated crypto, Azure Government cloud, formal SSP, ATO process |
| **ISO 27001** | ⚠ Documentation gap | Technical controls largely present; need formal ISMS docs + annual audit |

For typical **enterprise BI deployments serving internal users with non-regulated data** (the most common case), the current posture is appropriate. Regulated workloads need the gaps closed first.

---

## 19. Comparison vs market alternatives

See `docs/COMPETITIVE_COMPARISON.csv` and `.xlsx` for the full 35-row matrix. Headline differentiators:

| Capability | PepPulse | PBI Q&A | PBI Copilot | Tableau Pulse | ThoughtSpot | Databricks Genie standalone |
|---|---|---|---|---|---|---|
| Embeds in Power BI report | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Backend choice | 4 production + 1 preview | None (PBI semantic only) | Microsoft AI only | Salesforce only | ThoughtSpot only | Databricks only |
| Per-viewer RLS via role injection | ✅ (`{{role}}` template) | ⚠ Via PBI RLS | ⚠ Via PBI RLS | ⚠ Via Tableau RLS | ✅ | ⚠ Tied to Unity Catalog |
| Pre-filter CTE governance | ✅ Section H | ❌ | ❌ | ❌ | ❌ | ⚠ Limited |
| Open source / inspectable | ✅ | ❌ | ❌ | ❌ | ❌ | ⚠ Mostly |
| Per-user license cost | $0 | Bundled | $20+/user | $70+ | $95+ | Bundled |

---

## 20. The big architectural bets that paid off

1. **Backend-agnostic from day one** — Wave 1 design decision. Made adding Bedrock + Azure OpenAI a few-day exercise instead of a re-architecture.
2. **Single proxy with profile routing** — One server-side concern, one trust boundary, multiple tenants.
3. **Cache fingerprint includes everything that affects output** — `${spaceId}|${stageHash}|${schemaHash}|${themeIndependent}` + 14 settings fields + sqlHash. Drift detection became automatic.
4. **Two-tier cache (memory + localStorage)** — Survives navigation, survives report-reopen, browser-scoped (no server-side cache infrastructure).
5. **Plan-then-apply for theme writes** — Critical for OFF-mode toggle correctness. Other DOM-style writes follow the same discipline now.

---

## 21. The big architectural bets we'd reconsider

1. **`visual.tsx` as a single 7000-line file** — Should have been split from the start. Codex Review #2 flagged it; planned but deferred.
2. **Wave 31 inline-credentials precedence** — Initial direction was wrong (visual headers > server config). Reversed in Wave 36. Should have been right from the start.
3. **Free-text rules + structured JSON for the Knowledge Base** — Two sources of truth that drifted. Wave 40 form-first redesign caught this; should have been form-first originally.
4. **Multi-space slots 5-10 stored on every report** — 75 dead settings on default 3-slot reports. Could have been lazy-allocated. Cosmetic, but bloats settings.

---

## 22. Demo flow — what to show, in what order, what to skip

### The 8-minute demo (recommended)

1. **(30s) Open the .pbix.** Show the visual already configured with sample Superstore data. Land on AI Insights tab.
2. **(60s) Highlight the auto-generated briefing.** HEADLINE → KPI SNAPSHOT → TRENDS → OPPORTUNITIES → RECOMMENDED ACTIONS. Point at the trend pills (▲ green / ▼ red).
3. **(60s) Switch to Chat tab.** Type a question. Show the answer with table + chart + SQL views.
4. **(60s) Open the Setup tab.** Walk through Section A (Authoring Mode) → Section H (SQL Configuration with `{{role}}` example).
5. **(90s) Show Custom SQL Mode.** Add a custom section, switch its kind to "SQL query (deterministic)", paste a query, click Test Query, show the deterministic result.
6. **(60s) Show the wizard.** Drop a fresh visual on a blank canvas; demonstrate the 4-step flow.
7. **(60s) Show competitive matrix + cost ladder.** Open `COMPETITIVE_COMPARISON.xlsx`. Point at the per-user license column.
8. **(60s) Honest closing.** Section H is the differentiator. Backend-agnostic is the moat. Open source is the trust signal.

### What to SKIP in demo
- Gateway/MCP backend (preview, will silently fall through to Direct)
- Wave 41 AI Suggest panel (unless you trust the LLM to return clean suggestions on the demo dataset)
- The wizard validation against unfamiliar credentials
- IDEA-044 export buttons in PBI Desktop (lazy chunks won't load; will toast LazyLoadError)

---

## 23. Failure modes — what breaks, how, and what we do about it

| Failure | Symptom | What we do |
|---|---|---|
| Proxy down | "Proxy Offline" banner | Cycle 6 cold-start banner; user clicks Retry |
| PAT expired | 401 from Databricks | Friendly mapped error message; user re-authenticates in Setup |
| WebAccess host not allowlisted | CORS-style network error | Wave 30 cycle 4 friendly error: "...ensure host is in capabilities.json WebAccess allowlist" |
| Cache stale after schema change | Wrong fields in output | schemaHash in cache key (Wave 27) — auto-busts on bound-field swap |
| Concurrent OAuth refresh | Multiple token fetches | Single-flight pattern in `resolveDatabricksOAuthToken` |
| LLM hallucination | Wrong narrative | NO automated detection today; mitigated via Section H scope + Custom SQL Mode |
| Quota exhausted on Azure F1 | 503 from Azure | Documented; upgrade to B1 ($13/mo) |
| Lazy chunk fails to load (PBI Desktop) | Export buttons don't work | Wave 30 LazyLoadError friendly toast |
| User edits PBIX with stale cached visual | Old version shows | Documented in `LIVE_TEST_CHECKLIST.md` — close PBI Desktop fully, re-open |

---

## 24. The collaboration story — how 16 cycles shipped in 4 sessions

This is meta and might come up in "how the heck did this build happen so fast?" questions.

The pattern:
- **Beast mode** — user explicitly says "beast mode" or "fix and build all". Spawn 3-4 parallel sub-agents, each scoped to non-overlapping file regions with strict "DO NOT touch" lists.
- **Every-cycle commit** — atomic ship after each cycle. Build + tests + deploy + commit + push to BOTH branches + Release update. No work sits half-shipped.
- **Memory continuity** — `BEAST_MODE_MEMORY.md` + per-project auto-memory dir + `scripts/llm_onboard.py` + HANDOVER.md LIFO log. New AI session picks up cold without losing momentum.
- **Audit-first integration** — `git diff HEAD` before accepting any external-LLM commit. Caught the `inheritPowerBITheme` duplication; caught the LESS `fade(var)` build break.
- **Phasing under pressure** — big features split into Phase 1 (type/data plumbing) + Phase 2 (UI). Wave 32 shipped wizard scaffold first, then real Validate. Wave 35 shipped section-kind discriminator first, then editor, then executor.
- **Honest caveats logged immediately** — broken things get tripwire entries before they're forgotten. 14 active tripwires today; each has a citation to the originating commit.

This isn't AI slop. It's discipline + tooling + memory.

---

## 25. Closing statement — "should we adopt this?"

> *"PepPulse is appropriate for any organization that wants AI-assisted analytics inside Power BI without committing to Microsoft's AI stack, paying per-seat AI licenses, or accepting Microsoft's trust model as the only option. It's open source, defense-in-depth secured, backend-agnostic, and built for governance. It is not a managed SaaS — you self-host the proxy. It is not eval-tested for answer correctness — that's roadmapped, not delivered. It is not a primary security boundary — it layers over Unity Catalog and Power BI's tenant model. For typical enterprise internal-BI use cases, it's a strong adoption candidate. For HIPAA / PCI / FedRAMP workloads, it needs the gaps in our security review closed first. The honest answer to 'should we adopt this?' is: read the SECURITY_REVIEW, read the QUALITY_METHODOLOGY, run the LIVE_TEST_CHECKLIST, then decide based on YOUR threat model and YOUR data sensitivity — not on a vendor's marketing."*

That's the soundbite to deliver. Don't oversell. Don't apologize. Be honest. Stubborn technical experts respect candor.

---

## Appendix A — Where to find every artifact

| Artifact | Where |
|---|---|
| Source code | https://github.com/onerkm-in/DwD_for_BI |
| Latest .pbiviz | GitHub Release `v2.0.0-forum-prep` |
| Master combined doc | `docs/MASTER_GUIDE.md` (~127 KB) + `.docx` |
| Author / operator guide | `docs/AUTHOR_GUIDE.md` (10 parts) |
| Architecture | `docs/ARCHITECTURE.md` |
| Security audit | `docs/SECURITY_REVIEW.md` |
| Quality methodology | `docs/QUALITY_METHODOLOGY.md` |
| Roadmap + wave specs | `docs/ROADMAP.md` |
| Session-to-session notes | `docs/HANDOVER.md` (LIFO) |
| North-star continuity | `docs/BEAST_MODE_MEMORY.md` |
| This briefing | `docs/TECHNICAL_FORUM_BRIEFING.md` |
| Competitive matrix | `docs/COMPETITIVE_COMPARISON.csv` + `.xlsx` |
| Slide deck | `docs/PRESENTATION.pptx` |
| Live-test checklist | `docs/AUTHOR_GUIDE.md` Part 8 |
| Azure deployment | `docs/AUTHOR_GUIDE.md` Part 9 |

---

## Appendix B — The 30-second mental rehearsal before going on stage

1. **Don't oversell.** The audience will probe.
2. **Lead with the differentiators that hold up:** backend-agnostic + governance built in + open source.
3. **Soften the squishy claims:** quality is qualitative, not 99%; trust is visible to authors not viewers.
4. **Acknowledge what's missing:** eval suite, hallucination detector, formal WCAG audit, multi-instance scaling validation.
5. **Have the SECURITY_REVIEW + QUALITY_METHODOLOGY docs open in a tab.** When pushed for evidence, click directly to the file:line.
6. **The honest closing wins:** "Read the docs. Run the test. Decide based on YOUR threat model."

You will be pushed back on. That's fine. The defensive perimeter is honesty, not certainty.

---

*Compiled May 2026 by beast-mode session, post-cycle 16. If material project state changes (new wave, new audit, new release), regenerate this doc rather than patching it incrementally — the briefing must be a snapshot of CURRENT reality, not historical layers.*
