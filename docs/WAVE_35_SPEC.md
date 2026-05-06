# Wave 35 — Custom SQL Authoring Mode

> Fourth Authoring Mode where each Insights section is a direct SQL query against the bound backend. Deterministic numbers, no AI variance. Stacks with Section H CTE governance. **~7 dev-days.**

---

## Why this wave

Today all three Authoring Modes (Preset / AI-assisted / Custom JSON) generate **prompts** that an LLM translates to SQL. Output varies in shape and reliability — acceptable for narrative, risky for hard numbers (revenue, headcount, regulatory metrics, financial close).

Custom SQL skips the prompt-engineering layer: author writes the exact SQL per KPI/section, the visual executes it via the connected backend (or warehouse-direct), and renders the result as a card. **100% deterministic. Cacheable for hours instead of 30 minutes.**

This is the highest-value capability we can ship after the Wave 32 onboarding wedge — it directly closes the "AI variance" gap surfaced in [PEPPULSE_NARRATIVE_AUDIT.md](PEPPULSE_NARRATIVE_AUDIT.md) (item #5: "70%→99% accuracy is unmeasured").

---

## What it unlocks

1. **Deterministic numbers for the metrics that must be exact** — revenue, SLA compliance, audit counts, regulatory ratios.
2. **Faster + cheaper** — one round-trip; no LLM tokens for those sections.
3. **Cacheable for hours** — SQL hash + binding hash → near-permanent cache.
4. **Section H synergy** — author writes `FROM scoped_sales`; Section H CTE preamble auto-injects governance filters.
5. **Mixed-section pattern** — most powerful: hard KPIs via SQL, soft narrative via AI in the same Insights output.

---

## Architecture

### Section type discriminator
Every section gets a `kind` field:
```ts
type SectionKind = "ai" | "sql";

interface AiSection { kind: "ai"; title: string; promptInstructions: string; }
interface SqlSection {
  kind: "sql";
  title: string;
  sql: string;
  resultRender: "kpi" | "table" | "chart";
  format?: { numberStyle?: "currency" | "percent" | "compact"; showPriorPeriodDelta?: boolean; };
}
```

Existing sections default to `kind: "ai"` (back-compat).

### Execution path
- **Databricks Genie backend** — proxy already has `/sql/statements` endpoint; thread the SQL through with profile auth.
- **Azure OpenAI / Bedrock backends** — require explicit `warehouseConnection` in Setup (separate Databricks SQL Warehouse). Custom SQL mode disabled in Setup if no warehouse configured.
- **Section H CTE** — prepended to every SQL section before execution (existing pattern).

### Validation gates (pre-save)
- SQL syntax check (light — regex for forbidden keywords + paren balance)
- `EXPLAIN <sql>` dry-run via the backend (catches table-not-found, column-not-found, permission errors)
- Forbidden-tables denylist enforced (Section H pattern)
- DML keyword block (already in `sqlExecutor.js`)

### Cache strategy
Cache key extends [insightsCache.ts](../genieChatVisual/src/insightsCache.ts) with `sqlHash = djb2(section.sql)` for SQL-kind sections. TTL bumped from 30 min → 4 hours for SQL sections (deterministic — only invalidates on SQL edit, schema change, or manual refresh).

---

## Files

- **Create** `genieChatVisual/src/sqlSection.ts` (~180 LOC: types + validators + cache key extension)
- **Create** `genieChatVisual/src/sqlSectionRenderer.tsx` (~220 LOC: KPI big-number / table / chart renderers for SQL results — reuses existing chart primitives)
- **Modify** `genieChatVisual/src/setupStep5.tsx` Section B (~280 LOC: section editor variant with SQL textarea + Test Query button + result preview)
- **Modify** `genieChatVisual/src/visual.tsx` (~150 LOC: route SQL sections through executor instead of prompt builder; integrate renderer)
- **Modify** `genieChatVisual/src/insightsCache.ts` (~40 LOC: extend cache key with sqlHash; bump TTL for SQL sections)
- **Modify** `proxy/server.js` (~80 LOC: extend `/sql/statements` to accept Section H CTE preamble + per-profile auth; add `/sql/explain` for dry-run validation)
- **Modify** `genieChatVisual/capabilities.json` (~15 LOC: optional `warehouseConnection` config for non-Databricks backends)
- **Create** `genieChatVisual/tests/sqlSection.test.ts` (~140 LOC, ~12 vitest cases)
- **Modify** `proxy/__tests__/sqlExecutor.test.js` (~80 LOC, +5 jest cases for new section-aware execution path)

---

## Tests

### vitest (~12 cases)
- `sqlSection.types.test`: kind discriminator preserves serialization round-trip
- `sqlSection.validate.test`: rejects DML, accepts SELECT, catches paren imbalance
- `sqlSection.cache.test`: cache key includes sqlHash; SQL edit invalidates; schema change invalidates
- `sqlSection.render.test`: KPI renders big number with delta arrow; table renders columns; chart picks reasonable type
- `sqlSection.section_h.test`: CTE preamble correctly prepended before SQL execution

### jest (~5 cases)
- `sqlExecutor.kind_aware.test`: routes SQL sections through statement endpoint; AI sections through Genie message endpoint
- `sqlExecutor.cte_inject.test`: Section H CTE prepended; forbidden-tables denied
- `sqlExecutor.explain.test`: /sql/explain returns validation errors before save
- `sqlExecutor.cache_ttl.test`: SQL section TTL is 4h; AI section TTL is 30min

---

## Backend support matrix

| Backend | SQL execution path | Notes |
|---|---|---|
| Databricks Genie (Proxy) | Proxy `/sql/statements` with profile PAT/OAuth | Section H CTE auto-prepended |
| Databricks Genie (Direct) | Direct `/api/2.0/sql/statements` with PAT | Same; bypass proxy |
| Databricks AI Gateway | Same as Proxy | Wave 35 ships requiring Gateway end-to-end wiring complete |
| Azure OpenAI | Requires `warehouseConnection` (separate SQL warehouse) | SQL execution decoupled from chat backend |
| AWS Bedrock | Requires `warehouseConnection` | Same |

---

## Risk

- **New code surface** — visual now has TWO execution paths (NLP and direct SQL). Mitigation: shared cache + render layer; section-kind discriminator keeps the boundary clean.
- **Identity / RLS** — direct SQL executes under the profile's identity, just like Genie does. Section H `{{role}}` injection still works. No new identity model.
- **Author skill bar** — authors must write SQL. Mitigation: ship a starter library of SQL templates per common KPI shape (revenue / headcount / SLA / NPS). Document in REPORT_AUTHOR_GUIDE.

---

## Effort breakdown

| Piece | Days |
|---|---|
| Section type discriminator + cache extension | 0.5 |
| SQL section editor (textarea + Test Query + preview) | 1.5 |
| KPI big-number / chart / table renderer | 1.0 |
| Proxy `/sql/explain` for dry-run validation | 0.5 |
| Section H CTE auto-prepend at execution | 0.5 |
| Backend support matrix (warehouseConnection for OpenAI/Bedrock) | 1.0 |
| Tests (vitest + jest) | 1.0 |
| HANDOVER + REPORT_AUTHOR_GUIDE updates + starter SQL library | 1.0 |

**Total: 7.0 dev-days.** Add 1 day buffer for the warehouseConnection wiring on non-Databricks backends → **plan for 8 days**.

---

## Why this matters for the PepPulse pitch

This single capability flips one of the audit's biggest demo risks (`70%→99% accuracy is unmeasured`) into a strength: *"For the metrics that must be exact, authors write SQL directly — no AI in the loop. AI handles the narrative around the deterministic numbers."* That's a credible, measurable claim a sharp executive can verify.

It also makes the **Section H CTE preamble** materially more powerful — a feature we already ship today. A SQL section against a CTE-scoped data universe is governed-by-construction.

---

*Spec compiled from live UX brainstorm + beast-mode architecture review, May 2026.*
