# Genie AI Power BI Visual — Conversation Summary (Sanitized)

**Purpose:** Complete record of design decisions, prompts, and architectural choices from this build conversation, with all organizational references genericized.

**Project identity:** A Power BI custom visual that connects to Databricks Genie (natural-language-to-SQL AI). Designed to be **tenant-agnostic** — deployable by any organization without code changes.

---

## Table of Contents

1. [Project Vision & Capability Map](#1-project-vision--capability-map)
2. [UI/UX Redesign — Full Journey](#2-uiux-redesign--full-journey)
3. [Brand Theming (Generic Token System)](#3-brand-theming-generic-token-system)
4. [AI Insights Mode Design](#4-ai-insights-mode-design)
5. [Smart Chart Analyzer](#5-smart-chart-analyzer)
6. [Best-Practice Intelligence Layer](#6-best-practice-intelligence-layer)
7. [Audit & Code Review Prompts](#7-audit--code-review-prompts)
8. [Proxy Hosting Decision](#8-proxy-hosting-decision)
9. [Databricks Apps Deployment](#9-databricks-apps-deployment)
10. [All Production Prompts (Reusable)](#10-all-production-prompts-reusable)

---

## 1. Project Vision & Capability Map

The visual embeds AI-powered analytics directly inside Power BI reports. Users ask natural-language questions; Genie translates to SQL and returns answers grounded in live Databricks lakehouse data.

### Six capability areas identified

| Area | Scope |
|---|---|
| **Context injection** | What Genie knows about the PBI session (filters, highlights, drillthrough, bookmarks) |
| **Security & governance** | Who can ask what, and what Genie can see (auth, PAT rotation, field allow-lists, audit) |
| **Chat UX & interaction** | How the user experiences the AI (wizard, suggestions, follow-ups, voice) |
| **Visualisation & rendering** | Making results more than text (charts, sparklines, drilldown) |
| **Ops, deployment, infra** | Making it reliable at scale (hosting, rate limits, telemetry, CI/CD) |
| **Admin configurability** | Making it enterprise-manageable (lockdown mode, topic allowlists, per-role routing) |

### Key architectural decisions

- **Modular layered architecture** — host adapter → context builder → API client → UI, each in its own file
- **Proxy-first auth** — PAT never touches the browser; server-side token injection
- **XMLHttpRequest over fetch** — PBI Desktop blocks `fetch()` from custom visual iframes
- **Zero-dependency proxy** — Node.js built-ins only, deployable anywhere
- **CSS custom properties for all theming** — single source of truth, light/dark switch via `.dark` class

---

## 2. UI/UX Redesign — Full Journey

### Initial audit findings

The original UI had these problems:

- **Header** — permanent subtitle "Ask business questions grounded in your live Power BI context" wasted vertical space on every session
- **Answer metadata** — "Mode: Chat · Scope: Current filtered view · Context lines: 2 · Filters: 0" exposed debug info to all users by default
- **Chart builder** — "Build a visual from result" instruction header plus "Self-service" badge added zero value after first use
- **VISUAL / X AXIS / Y AXIS dropdowns** — always visible, treating the UI like a dev form instead of a product
- **Chart bars** — all same color, no accent on outliers, raw column names like `yoy_change_pct` leaked into axis labels
- **Feedback row** — `Was this helpful?` occupied permanent space on every message
- **Compose bar** — orphaned "Answer ready." status floated above with no visual connection; Chat/Agent pills unexplained to business users
- **Spacing** — huge gaps between user bubbles and AI answers; everything had same visual weight

### Redesign principles

1. **Compact header** — 36px max height, single row, no subtitle
2. **Context bar** — dedicated 28px strip showing active PBI filters as pills, hidden when no filters active
3. **Progressive disclosure** — axis controls behind "Customize axes ▾", dev metadata behind "▶ Details" toggle
4. **Hover-reveal feedback** — feedback row opacity 0 by default, 1 on `.ai-row:hover`
5. **Smart chart defaults** — highest bar gets accent color automatically, column names auto-formatted
6. **Inline ranked lists** — when Genie returns a simple ranking (e.g., sales by person), render with inline proportion bars directly in the answer bubble rather than a separate chart
7. **Follow-up chips** — derived from result column names after every answer; no AI call needed
8. **Suggested questions bar** — above compose always, pre-loaded from format pane setting
9. **Consolidated export** — single "Export ▾" dropdown replaces four separate buttons

### Column name formatter

```typescript
function formatColumnName(col: string): string {
  return col
    .replace(/_/g, ' ')
    .replace(/\bpct\b/gi, '%')
    .replace(/\byoy\b/gi, 'YoY')
    .replace(/\btotal\b/gi, 'Total')
    .split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
```

### Axis label formatter (handles dates + truncation)

```typescript
function formatAxisLabel(val: unknown, columnName: string): string {
  if (val === null || val === undefined) return '';
  const str = String(val);

  // WHY: detect ISO date, format as "Jan '14" for compactness
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const months = ['Jan','Feb','Mar','Apr','May','Jun',
                      'Jul','Aug','Sep','Oct','Nov','Dec'];
      return `${months[d.getMonth()]} '${String(d.getFullYear()).slice(-2)}`;
    }
  }

  // WHY: truncate long strings with ellipsis instead of trailing dots
  if (str.length > 14) return str.slice(0, 12) + '…';

  return str;
}
```

---

## 3. Brand Theming (Generic Token System)

**Important design decision:** the codebase is organization-agnostic. The palette below is the **default theme**, overridable at runtime via the `accentColorOverride` format pane setting. No organization-specific color values or names are hardcoded in source.

### Default palette — corporate neutral with iridescent accent

Chosen for enterprise analytics tools generally (balanced, professional, readable in both modes):

**Light mode tokens:**
```css
--accent-primary:  #0096D6;  /* Rich blue — buttons, links, active states */
--accent-send:     #28458E;  /* Deep navy — send button, user bubbles */
--accent-teal:     #00B4A6;  /* Iridescent teal — context pills, connection badge */
--bg-base:         #F5F7FA;  /* Page background */
--bg-surface:      #FFFFFF;  /* Cards, header, compose */
--bg-raised:       #EEF1F7;  /* Hover states, axis row */
--bg-user-bubble:  #28458E;  /* User message bubble */
--fg-user-bubble:  #FFFFFF;
--bg-ai-bubble:    #FFFFFF;
--border-default:  rgba(40,69,142,.14);
--border-strong:   rgba(40,69,142,.28);
--text-primary:    #0F1E3D;
--text-secondary:  #3A4A6B;
--text-muted:      #7A88A8;
--conn-bg:         rgba(0,152,74,.12);
--conn-fg:         #006B35;
--conn-border:     rgba(0,152,74,.30);
--bar-top:         #0096D6;
--bar-rest:        #B8D8EE;
```

**Dark mode tokens (`.dark` class override):**
```css
--accent-primary:  #00B4A6;  /* Iridescent teal becomes dominant */
--accent-send:     #00B4A6;
--bg-base:         #0D1117;
--bg-surface:      #161C26;
--bg-raised:       #1E2635;
--bg-user-bubble:  #1A2F6B;
--fg-user-bubble:  #D6E4FF;
--bg-ai-bubble:    #1E2635;
--text-primary:    #E8EDF8;
--text-secondary:  #9DADC8;
--text-muted:      #5A6A85;
--bar-top:         #00B4A6;
--bar-rest:        #1E3A50;
```

### Rationale

- Corporate deep blue reads as "enterprise trustworthy" without being any specific brand
- Iridescent teal adds visual interest and becomes the primary accent in dark mode (where deep blue reads as dull)
- Palette works as-is for most enterprise deployments
- Any organization can override via `accentColorOverride` setting without touching code

### Rule

> **Organization name, logo, or brand color values must NEVER appear hardcoded in source code.** They can only enter the system via:
> 1. Runtime format pane settings
> 2. Databricks list-of-values (LOV) responses from queries
> 3. User-configurable fields in the setup wizard

---

## 4. AI Insights Mode Design

### Concept

The visual operates in three modes, toggled via segmented control in header top-right:

1. **AI Insights** (default on load) — proactive auto-analysis, runs on load and on filter change
2. **Chat** — user-typed questions with Genie answers
3. **Agent** — multi-step autonomous analysis (longer polling, 120 attempts)

### Insight types generated in parallel

| Type | Prompt purpose |
|---|---|
| **Trend shift** | Identify the single most significant trend shift, change point, or anomaly |
| **Top contributors** | Identify top 1-3 contributors driving the primary metric |
| **Next questions** | Suggest 4 specific, answerable follow-up questions |
| **Custom** | User-defined prompts from settings (one per line) |

### Key mechanics

- **Parallel Genie calls** via `Promise.all` — 3-4x API load vs chat mode
- **Context fingerprinting** — hash of filter state, skip re-run if unchanged
- **1.5s debounce** — non-negotiable, prevents slicer drag from spamming requests
- **Structured JSON responses** — each prompt demands JSON output with fallback parser for markdown code fences
- **Graceful degradation** — if one insight fails, others still render
- **Auto-run toggle** — `insightsAutoRun` setting lets admins disable auto-regeneration in heavy workspaces

### Insight card structure

```typescript
interface Insight {
  id: string;
  kind: 'trend' | 'driver' | 'custom' | 'next-questions';
  title: string;           // Insight-driven, e.g. "July 2014: 50% return rate — 10× median"
  body: string;            // 1-2 sentences with **bold** values
  confidence: 'high' | 'medium' | 'low';
  miniChart?: {
    type: 'sparkline' | 'bar';
    values: number[];
    highlightIndex?: number;
  };
  keyMetric?: { value: string; label: string };
  followUpPrompt: string;  // Question sent to Genie when user clicks "Explore →"
}
```

### Mode switching behavior

When user types in compose while in Insights mode → `setMode('chat')` and send the question. The Insights pane persists in memory so switching back preserves the generated insights until filters change.

---

## 5. Smart Chart Analyzer

### Architecture

A middle layer between Genie's raw response and the chart renderer. Genie returns data + column metadata; the analyzer inspects and decides:

- Chart type (with confidence score)
- Axis selections
- Color emphasis (outlier highlighting)
- Warnings when user overrides

### Column classification

```typescript
type ColumnRole = 'dimension' | 'measure' | 'temporal' | 'identifier';

interface ColumnProfile {
  name: string;
  displayName: string;
  dataType: string;
  role: ColumnRole;
  format?: 'currency' | 'percent' | 'number' | 'date' | 'text';
  cardinality?: number;
}
```

Classification heuristics:
- **Temporal** — data type is date/timestamp, or values match ISO date pattern
- **Identifier** — column name matches `(_id$|^id$|_key$|guid|uuid)`
- **Measure** — numeric type; format inferred from name patterns (`_pct` → percent, `revenue/cost/amount` → currency)
- **Dimension** — string categorical

### 8 Chart selection patterns

| Pattern | Columns | Recommended chart |
|---|---|---|
| 1 | 1 measure + 1 temporal | **Line** (time trend) |
| 2 | 1 measure + 1 dimension | **Bar** (comparison) |
| 3 | 2 measures + 2 dimensions | **Grouped bar** |
| 4 | Multiple measures, no dimension | **Multi-measure KPI** |
| 5 | Single row + single measure | **KPI card** |
| 6 | 1 measure + 1 dimension (≤5 values) | **Pie** (optional) |
| 7 | 1 measure + 1 dimension (many values) | **Bar** |
| 8 | Complex multi-column | **Table** (fallback) |

### Override warnings

When user switches from recommended type to something else, generate non-blocking warning:

- Pie with >5 slices → "Hard to read past 5 slices. Bar chart would be clearer."
- Line on categorical X → "Line implies continuity. Bar may be more honest."
- KPI with multiple rows → "KPI shows one number. Which row should we display?"
- Sample size <10 → "Small sample (n=X) — interpret trends with caution."
- Bar with >30 bars → "Many bars. Consider filtering to top 10-20 for clarity."

### Auto-generated insight titles

If max value >3× median of the dataset, generate insight-driven title:

> Example: "Chuck Magee: 708 — 10× the median"

Rather than generic: "Total Sales by Person"

---

## 6. Best-Practice Intelligence Layer

Genie returns raw data — no statistical honesty, no sample size warnings, no visualization intelligence. That logic lives in the visual as an analyzer layer that applies best practices automatically.

### Principles encoded in analyzer rules

**Statistical honesty:**
- Small sample (n<30) → auto-append caution note
- Outlier detection (max >3× median) → highlight in chart and title
- Sample size always labeled

**Chart type selection:**
- Right chart for the job (pattern-matched from column roles)
- Refuse pie >5 slices with bar fallback suggestion
- Line only for temporal axis
- KPI only for single values

**Labeling & titles:**
- Insight-driven titles, not generic
- Auto-format column names (`yoy_change_pct` → "YoY Change %")
- ISO dates → "Jan '14" compact format
- Units inferred from column name patterns

**Visual design:**
- Single accent color (no rainbow palettes)
- Highest value gets accent; rest neutral
- User-select enabled on answer text

**Mistake prevention:**
- Y-axis starts at 0 by default (no truncation for exaggeration)
- Warnings on suboptimal user choices
- Column name auto-formatting prevents raw database labels

---

## 7. Audit & Code Review Prompts

### The "holy grail" single-prompt audit

One prompt combining four reviewer lenses (senior engineer, principal engineer, security engineer, refactoring specialist). Key sections:

1. Executive summary (health rating, top 3 risks, production readiness)
2. Critical findings (fix before ship)
3. High priority findings (this sprint)
4. Medium/Low findings (tech debt)
5. Dead/unused code
6. Refactoring recommendations
7. Quick wins (<30 min each)
8. What could not be audited

**Rules embedded:**
- Quote problematic code exactly
- Every security finding requires working exploit payload
- No padding — "None found" if clean
- Deduplicate findings across lenses
- Severity definitions: Critical / High / Medium / Low

### Specialized prompts available

- **Prompt 1** — Senior Engineer balanced audit (regular PR review)
- **Prompt 2** — Principal Engineer brutal production audit (pre-deploy gate)
- **Prompt 3** — Security-only audit (when touching auth/data/secrets)
- **Prompt 4** — Refactoring/cleanup audit (legacy code, new features on messy modules)
- **Prompt 5** — Full-spectrum single-pass audit (quarterly, handoff, pre-launch)

### Audit outcome on this codebase

All findings were **Low severity and cosmetic**:

1. `npm update react react-dom @types/react @types/react-dom` — patch upgrades
2. `npm install powerbi-visuals-utils-formattingmodel@6.2.2` — minor bump
3. Replace placeholder email in `pbiviz.json` with real team email
4. Replace placeholder author name in `pbiviz.json`
5. When ready, upgrade `powerbi-visuals-api` to `~5.11.0`
6. Defer TypeScript 6.x until `powerbi-visuals-tools` supports it

---

## 8. Proxy Hosting Decision

### Six options compared

| Option | Code changes | Cold start | Monthly cost | Verdict |
|---|---|---|---|---|
| Desktop-only | None | N/A | $0 | Ship today for POC |
| **Databricks Apps** | 2-3 hrs refactor | None | Included in Databricks | **Recommended** |
| Azure Container Apps | Minor | 1-2s (scale-to-zero) | $2-8 | Good for Azure-first orgs |
| Azure App Service B1 | Minor | None | ~$13 | Fine but always-on tax |
| Cloudflare Workers | Rewrite | ~10ms | $0 under 100K req/day | Interesting for edge |
| Skip proxy | N/A | N/A | N/A | Breaks Genie use case |

### Why Databricks Apps wins

- Same platform as Genie itself — single compliance boundary
- Uses Databricks service principal OAuth (no separate PAT management)
- Managed scaling, TLS, and identity
- No external Azure subscription needed
- Launched 2024 specifically for cases like this

---

## 9. Databricks Apps Deployment

### Required structure

```
/databricks-app/
  ├── app.js            # Refactored proxy entry point
  ├── app.yaml          # Runtime config
  ├── package.json      # Minimal manifest, zero deps
  └── .gitignore
```

### Key refactor rules

1. Keep zero-dependency (Node.js built-ins only)
2. Bind to `0.0.0.0` on `process.env.DATABRICKS_APP_PORT`
3. Remove JSONL file writes — use structured `console.log` (app logs query via SQL later)
4. Use service principal OAuth token from `process.env.DATABRICKS_TOKEN` — no more PAT env var
5. Strict target-host validation — only allow the workspace's own hostname
6. CORS allowlist Power BI domains + localhost for dev
7. Keep `VISUAL_ENABLED` kill switch as env var read at request time

### app.yaml

```yaml
command: ['node', 'app.js']
env:
  - name: VISUAL_ENABLED
    value: 'true'
```

### Deployment commands

```bash
# Sync files
databricks sync ./databricks-app /Workspace/Users/<USER_EMAIL>/genie-proxy-app

# Create app (one-time)
databricks apps create genie-proxy-app

# Deploy
databricks apps deploy genie-proxy-app \
  --source-code-path /Workspace/Users/<USER_EMAIL>/genie-proxy-app

# Get URL
databricks apps get genie-proxy-app
```

### Authorization model

- App runs as service principal (simpler path for Phase 1)
- Service principal needs `CAN USE` permission on the Genie Space
- For future RLS: forward user OAuth token instead of using service principal

---

## 10. All Production Prompts (Reusable)

The master prompt for any fresh Claude Code session (copy entire block):

```
I am working on a Power BI custom visual called "Genie AI Assistant" that connects
to Databricks Genie. Built with React + TypeScript using the Power BI custom
visuals SDK. Proxy is a zero-dependency Node.js 18+ ESM HTTP server in
tools/genie-proxy.mjs.

## DESIGN PRINCIPLES (non-negotiable)

- Visual is tenant-agnostic. No organization name, logo, or brand color hardcoded
  in source code. Organization identity only enters via format pane settings or
  database LOVs at runtime.
- All colors via CSS custom properties (--accent-primary, --bg-surface, etc).
  Light/dark mode via .dark class toggle.
- XMLHttpRequest only, never fetch() — PBI Desktop blocks fetch from visual iframes.
- Zero external npm packages in the visual. Zero dependencies in the proxy.
- LESS for styles, no CSS-in-JS.
- TypeScript strict mode, avoid any types.

## CURRENT ARCHITECTURE (already built)

### Source files (8 files, ~7,400 lines)
- src/visual.tsx — Main React UI (7 components)
- src/genie.ts — GenieClient API wrapper
- src/contextBuilder.ts — PBI context extraction with PII redaction
- src/settings.ts — Format pane model (6 cards, 22 properties)
- src/analyzer.ts — Smart chart recommendation engine
- src/insights.ts — Proactive AI Insights engine
- src/viewport.ts — Responsive breakpoints
- style/visual.less — All styling, dual CSS token system

### Three UI modes
- AI Insights (default) — proactive parallel Genie prompts, context-fingerprinted
- Chat — interactive Q&A with smart chart defaults
- Agent — extended polling (120 attempts) for multi-step workflows

### Proxy (tools/genie-proxy.mjs)
- /health — returns {status, enabled, timestamp}
- /feedback — appends to outputs/genie-feedback.jsonl
- /api/* — forwards to Databricks with token injection

## DO NOT TOUCH
- src/genie.ts API client logic
- XMLHttpRequest transport
- Existing polling or result parsing
- capabilities.json WebAccess entries (I update these manually)
- pbiviz.json

## WHAT NEEDS DOING (pick one phase per session)

### Phase A — Context injection expansion
File: src/contextBuilder.ts
Add: cross-visual highlight state, active page name from host.page?.displayName,
drillthrough parameter extraction.
Output format (structured):
  [PBI Context]
  Page: {pageName}
  Filters active: {filterSummary}
  Focused on: {highlightedValues}
  Drillthrough: {drillthroughSummary}
  Fields bound: {fieldList}

### Phase B — Security hardening in proxy
File: tools/genie-proxy.mjs
Add: per-user AAD token forwarding via X-PBI-User-Token header,
in-memory rate limiting (60 req/min per IP), audit logging to
outputs/audit.jsonl (redact tokens), strict CORS allowlist of Power BI domains,
enhanced /health with {requestsLastMinute, uptimeSeconds}.

### Phase C — Admin/governance settings
File: src/settings.ts + src/visual.tsx
Add format pane section "Governance":
- allowedTopics: comma-separated keywords. Prepend to prompts.
- contextPrefix: free text prepended to every prompt.
- lockSettings: hides gear icon and drawer from end users.
- genieSpaceMap: JSON mapping RLS roles to Genie Space IDs.

### Phase D — Circuit breaker
File: src/genie.ts
Add: exponential backoff on polling (1.5s → 3s → 6s, max 30s).
After 5 consecutive failures, open circuit and reject with "service temporarily
unavailable" for 60s.

## OUTPUT FORMAT
- Complete files for new files
- // CHANGE START / // CHANGE END markers for targeted changes to existing files
- After each file: 3-bullet "What this does" summary
- Validation checklist at end of each phase

Tell me which phase to start with.
```

---

## Sanitized audit action list

```
# | Action | Severity
1 | npm update react react-dom @types/react @types/react-dom | Low — zero risk
2 | npm install powerbi-visuals-utils-formattingmodel@6.2.2 | Low — minor upgrade
3 | Replace placeholder email in pbiviz.json with real team email | Low — blocks AppSource
4 | Replace placeholder author name in pbiviz.json | Low — cosmetic
5 | Upgrade powerbi-visuals-api to ~5.11.0 when ready | Low — gains new API features
6 | Defer TypeScript 6.x until powerbi-visuals-tools supports it | Info — no action now
```

---

## Production readiness summary

**Complete and shippable:**
- All UI redesign (theme tokens, 3-mode toggle, clean chat, AI Insights pane)
- Smart chart analyzer with 8 patterns and override warnings
- AI Insights engine with parallel prompts and context fingerprinting
- 6-card format pane with 22 settings
- Proxy with kill switch, domain validation, feedback capture
- Setup wizard (single-page guided)
- Validation checklist, SLOs, redaction policy documented

**Outstanding before production:**
- Move PAT to Key Vault (30 min)
- Lock proxy CORS to PBI domains (30 min)
- Verify insightsSettings synced in capabilities.json (15 min)
- Deploy proxy (1-3 hrs depending on platform)
- Update WebAccess URLs, rebuild, publish (30 min)

**Nice-to-haves post-launch:**
- Context injection expansion (cross-visual highlight, page name, drillthrough)
- Per-user AAD token forwarding
- Proxy rate limiting + audit logging
- Circuit breaker in genie.ts
- Governance card (allowedTopics, lockSettings, genieSpaceMap)
- CI/CD pipeline, visual signing

---

*End of sanitized conversation summary. All organizational references have been genericized. This document can be shared, referenced, or used as a template for similar projects at any organization.*
