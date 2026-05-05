# Section H — SQL Configuration

> **Audience:** Report authors / data engineers who need to scope every AI request to a region, role, or pre-filtered dataset.
> **Coverage:** Both AI Insights AND Chat surfaces. Single-space AND multi-space connectors.
> **Last verified:** Live proxy roundtrip on 2026-05-05 returned conversation_id with status SUBMITTED — prefix arrives at Databricks Genie verbatim.

## What it does (one paragraph)

Section H injects a parameterized SQL preamble into **every** AI request the visual sends to Databricks Genie. The AI is instructed to build all its SQL on top of your supplied CTE (e.g., `WITH scoped AS (SELECT * FROM sales WHERE region = 'APAC')`) instead of querying the base tables directly. Combined with `{{role}}` template substitution, it lets you scope data per-viewer-role without writing real SSO. Unity Catalog still enforces OLS on top — Section H is prompt-layer scoping, not a security replacement.

## The three fields

### 1. Base CTE / WITH clause (`sqlCtePreamble`)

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

### 2. Forbidden Tables / Views (`sqlForbiddenTables`)

Comma-separated table or view names the AI must never reference. Applied **in addition to** Forbidden Columns in Section C. Cap: **2,000 characters total**, **64 chars per entry**.

Strict identifier validation: each entry must match a SQL identifier pattern (bare/dotted/bracketed/quoted/backticked). Multi-word phrases or sentence fragments are dropped at sanitization time — this prevents prompt-injection attempts that try to smuggle directives by impersonating "table names".

**Example:**
```
raw_pii, staging_customers, internal_audit_log, dim_employee_salaries
```

### 3. Inject Viewer Role into Prompt (`sqlRlsHintEnabled`)

When ON, sends `[Context] Current viewer role: "<role>"` as a context hint to the AI on every request. Pair with `{{role}}` in your CTE or WHERE filter.

The visual cannot read the viewer's actual login identity (PBI sandbox blocks it). The role comes from Section A's role selector or a DAX measure the report author binds (e.g., `USERPRINCIPALNAME()` switch). **This is a trust shortcut**: a malicious report author could mint claims for any role. Adequate for trusted-author enterprise BI, inappropriate for multi-tenant SaaS.

## Coverage matrix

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

## Worked examples

### Example 1: Region-scoped CTE for a multi-region report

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

### Example 2: Year-scoped CTE for "current year only" reports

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

### Example 3: PII column blacklist (combine Section C + Section H)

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

## Sanitization rules (what the proxy strips before sending)

These run automatically — you don't need to configure anything, but knowing them helps you write defensive content:

| Field | Sanitization |
|---|---|
| `sqlCtePreamble` | Control chars stripped, line endings normalised, blank-line runs capped at 2, length capped at 5,000 chars. |
| `sqlForbiddenTables` | Each comma-split entry must match SQL identifier regex (`^([A-Za-z_][\w.]*\|`...`\|[...]\|"..."\|'...')$`); fails drop. Length capped at 2,000 total, 64 per entry. |
| `runtimeForbiddenColumns` (Section C) | Same identifier rule as forbidden tables. |
| `{{role}}` substitution value | Quotes, semicolons, comment markers (`--`, `/*`, `*/`), and standalone SQL keywords (SELECT/INSERT/UPDATE/DELETE/DROP/CREATE/ALTER/TRUNCATE/MERGE/REPLACE/UNION/EXEC/GRANT/REVOKE/FROM/WHERE/JOIN/INTO/TABLE/VIEW/DATABASE/SCHEMA) all stripped from the substituted value. Then capped at 64 chars. |

**A hostile role like `APAC'; DROP TABLE users; --` becomes `APAC users` after sanitization** — quotes/semicolons/comment markers stripped, DROP and TABLE keywords removed. The bare word "users" is harmless inside the author's quoted context (`region = 'APAC users'` returns no rows but doesn't break out).

## Cache invalidation

The Insights cache key (Wave 27) includes all 6 governance fields:
- `sqlCtePreamble`
- `sqlForbiddenTables`
- `sqlRlsHintEnabled`
- `runtimeForbiddenColumns`
- `runtimeMandatoryRowFilter`
- `runtimeReadOnlyEnforced`

Toggling any of them invalidates cached Insights runs — your next AI Insights refresh will fire a fresh pipeline that respects the new governance, instead of returning stale non-governed output.

## Live test — how to verify it's working

**Step 1:** Configure Section H with a base CTE that's clearly unique (e.g., `WITH only_central AS (SELECT * FROM sales WHERE region = 'Central')`). Click Apply Changes.

**Step 2:** Open Developer Tools → Diagnostics tab.

**Step 3:** Send a question in the Chat tab: "show me top 5 categories by sales".

**Step 4:** In the response card, click "View SQL" (visible if `showSql` is on). You should see SQL that starts with `WITH only_central AS (...)` and references `only_central` in the `FROM` clause, NOT `FROM sales` directly.

**Step 5:** In Developer Tools → Diagnostics, find the latest stage trace for the request. The "Assembled prompt" panel shows the FULL prefix the proxy received. You should see your Section H CTE inline with `[MANDATORY]` markers.

**Step 6 (verified live by us 2026-05-05):** A POST to `/assistant/conversations/start` with the Wave 22 governance prefix in the `content` field returned `conversation_id=01f1482098a71826a0327170a6f0c783` with `status=SUBMITTED`. The Genie space accepted the question with the prefix verbatim — visible in `message.content` at the top of the response.

## When NOT to use Section H

- **Multi-tenant SaaS where viewers are untrusted.** Section H relies on the report author trustfully binding `User Role`. A malicious report author could spoof. Use **Tier C — PBI Embedded sidecar** instead (see `docs/REPORT_AUTHOR_GUIDE.md` Recommended Security Setup).
- **When you need true per-viewer audit** in Databricks. Section H sends every query under the same Service Principal identity. Use Tier C or true SSO for per-viewer audit trails.
- **When data is already perfectly governed by Unity Catalog row filters/column masks.** UC enforcement runs at the SQL execution layer regardless of what the AI asks. Section H is defense-in-depth, not a UC replacement — if UC is already covering the case, Section H adds clutter without adding security.

## Tripwires

- **Don't put real PII in the CTE preamble.** The CTE goes into the prompt context — anyone who can read the prompt (via Diagnostics or proxy logs) can see it. Use column allowlists in the CTE projection if you want to avoid exposing column names.
- **Don't reference tables that don't exist.** The AI will faithfully try to use them, fail, and report the error. The auto-introspection feature is on the IDEA-040 Phase 2 roadmap — not yet implemented.
- **`{{role}}` is sanitised aggressively.** A role string like `Sales Manager` becomes `Sales Manager` (passes through) but `Sales; DROP` becomes `Sales` (semicolon + DROP stripped). If your DAX role measure can produce strings with SQL keywords, expect them to be stripped before substitution.
- **The CTE applies to ALL Genie calls, including admin probes from Developer Tools.** This is intentional — it means even debugging traffic respects governance — but it can confuse you when probe queries return empty results. Disable the CTE temporarily if you need to query base tables for diagnosis.

## Related

- `docs/REPORT_AUTHOR_GUIDE.md` — full **Recommended Security Setup (No-SSO Production)** ladder (Tier A PAT → Tier B SP+UC → Tier C Embedded SSO).
- `docs/ARCHITECTURE_DESIGN.md` Page 3 — Security Tier Ladder with capability matrix.
- `proxy/server.js` `runLocalSupervisor()` — load-bearing doc-comment confirming the governance prefix flows to all helper spaces in supervisor mode.
- `genieChatVisual/src/genie.ts` `buildRuntimeScopePrefix()` — the function that assembles the prefix from the 6 governance fields and applies sanitization.
- `genieChatVisual/tests/security.test.ts` Wave 22 block — 87 tests pinning the sanitization contract.
