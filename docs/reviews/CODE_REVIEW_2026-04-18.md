# Code Review 2026-04-18

Scope: end-to-end review of the current MVP across the Power BI custom visual, proxy scripts, sandbox tooling, Python explorers, and report/config glue.

## Findings

### 1. Home snapshot lineage was broken between the visual and proxy

Severity: High

Before this review, the visual called the proxy home endpoint with a flattened prompt preview, while the proxy home builder expected structured `measures`, `dimensions`, `filterCount`, and `scope`. That meant proxy-generated snapshot content could not reliably reflect the report binding.

Current state:

- Fixed in `genieChatVisual/src/visual.tsx`
- Consumed in `scripts/genie-proxy.mjs`
- Traced in `docs/reviews/FEATURE_LINEAGE.md`

### 2. Genie field validation was checking the wrong direction

Severity: High

The original validation logic compared the configured Genie field list against the fields currently bound in Power BI. In normal use that creates noisy false warnings whenever the configured Genie view contains more fields than the current visual binding.

Current state:

- Fixed in `genieChatVisual/src/visual.tsx`
- Backed by explicit `boundFieldNames` in `genieChatVisual/src/contextBuilder.ts`

### 3. Negative values were rendered misleadingly in charts

Severity: Medium

The chart layer used absolute values for bar width and line placement, which turned negative values into visually positive ones. That is the kind of bug that quietly erodes trust.

Current state:

- Fixed in `genieChatVisual/src/visual.tsx`
- Styled in `genieChatVisual/style/visual.less`

### 4. Python "run all" lineage stopped before the Genie explorer

Severity: Medium

`python/run_all.py` did not include `python/11_genie.py`, and `python/11_genie.py` was not wired to shared env config. The docs said "runs all explorers," but the code path stopped at 10.

Current state:

- Fixed in `python/run_all.py`
- Fixed in `python/config.py`
- Fixed in `python/11_genie.py`

## Residual risks

### 1. Proxy conversation routing state is in-memory only

Location: `scripts/genie-proxy.mjs`

The `conversationRegistry` map has no eviction or persistence. That is acceptable for local development and light internal use, but it is not ideal for a long-running shared deployment.

### 2. Chart selection remains intentionally lightweight

Location: `genieChatVisual/src/visual.tsx`

The current renderer still chooses the first numeric series it can find. The negative-value fix makes it more truthful, but it is still not a full semantic chart recommender.

### 3. Live integration behavior still needs tenant/workspace validation

Reviewed locally:

- TypeScript compile
- ESLint
- `pbiviz package`
- Node syntax checks
- Python bytecode compilation

Not exercised in this review:

- Live Databricks Genie workspace
- Power BI Desktop runtime interaction
- Power BI Service tenant policy behavior

## Files reviewed

- `genieChatVisual/src/`
- `genieChatVisual/style/visual.less`
- `genieChatVisual/capabilities.json`
- `genieChatVisual/pbiviz.json`
- `genieChatVisual/package.json`
- `scripts/`
- `python/`
- `README.md`
- `powerbi-sandbox/README.md`
- `docs/reviews/`
- sample embedded visual metadata under `SampleSuperStoreAnalysis.Report/`

## Review outcome

No open critical blocker remains in the current guided-chat MVP after the fixes in this pass. The repo is materially stronger now: better lineage, better validation, more honest charting, cleaner docs, and a more truthful "run all" workflow on the Python side.
