# Feature Lineage

This document traces the current guided-chat MVP end to end so review work can follow a feature from report binding to UI behavior, proxy handling, packaging, and operator documentation.

## Visual bootstrap

- Power BI visual entry: `genieChatVisual/src/visual.tsx`
- Format pane model: `genieChatVisual/src/settings.ts`
- Capabilities and roles: `genieChatVisual/capabilities.json`
- Visual package metadata: `genieChatVisual/pbiviz.json`
- Embedded sample report instance: `SampleSuperStoreAnalysis.Report/definition/pages/6f4c2d4827a836046d99/visuals/bcf4573d63a59bf3e4d7/visual.json`

## Configuration lineage

Feature: Databricks connection and visual settings

- Settings contract: `genieChatVisual/src/settings.ts`
- Power BI object schema: `genieChatVisual/capabilities.json`
- Runtime validation: `genieChatVisual/src/visual.tsx`
- Operator docs: `README.md`, `powerbi-sandbox/README.md`

Notes:
- `sendContextToGenie` now exists in both `settings.ts` and `capabilities.json`
- Validation now checks bound Power BI fields against the configured Genie field list rather than the reverse

## Context lineage

Feature: Power BI binding to prompt context and guided filters

- Data extraction: `genieChatVisual/src/contextBuilder.ts`
- Bound field tracking: `genieChatVisual/src/contextBuilder.ts`
- Prompt assembly: `genieChatVisual/src/visual.tsx`
- Privacy toggle: `genieChatVisual/src/settings.ts`

Notes:
- `ContextSummary` now carries `boundFieldNames` so field validation is based on the actual binding, even for high-cardinality categories omitted from the summary text
- `safeContextText()` redacts email and phone patterns before prompt construction

## Home snapshot lineage

Feature: initial snapshot, risks, opportunities, and changes

- Local fallback model: `genieChatVisual/src/visual.tsx`
- Proxy home endpoint: `scripts/genie-proxy.mjs`
- Visual-to-proxy payload: `genieChatVisual/src/visual.tsx`

Notes:
- The visual now sends structured `measures`, `dimensions`, `filterCount`, `scope`, and `boundFieldNames` to the proxy home endpoint
- This closes the earlier lineage break where the proxy expected structured report context but the visual only sent a flattened prompt preview

## Conversation lineage

Feature: guided actions and freeform chat

- Guided prompts and action wiring: `genieChatVisual/src/visual.tsx`
- Client transport and polling: `genieChatVisual/src/genie.ts`
- Assistant routing and upstream forwarding: `scripts/genie-proxy.mjs`

Notes:
- Direct mode talks to Genie REST endpoints from the visual
- Proxy mode adds assistant profile routing, feedback capture, and policy controls

## Chart lineage

Feature: table/chart/narrative switching for query results

- Message parsing and view selection: `genieChatVisual/src/genie.ts`, `genieChatVisual/src/visual.tsx`
- Lightweight chart rendering: `genieChatVisual/src/visual.tsx`
- Chart styling: `genieChatVisual/style/visual.less`

Notes:
- Negative values are now plotted against a zero baseline instead of being converted to absolute values
- The chart layer remains intentionally lightweight and is documented as such in `README.md`

## Feedback lineage

Feature: answer feedback

- UI controls: `genieChatVisual/src/visual.tsx`
- Client submission path: `genieChatVisual/src/genie.ts`
- Storage: `scripts/genie-proxy.mjs`
- Output location: `outputs/genie-feedback.jsonl`

Notes:
- Direct mode keeps feedback local to the session
- Proxy mode persists feedback to JSONL with a timestamp

## Sandbox and packaging lineage

- Visual package scripts: `genieChatVisual/package.json`
- Local sandbox builder: `scripts/new-powerbi-sandbox.mjs`
- Windows sandbox builder: `scripts/New-PowerBISandbox.ps1`
- Sandbox instructions: `powerbi-sandbox/README.md`

## Python explorer lineage

- Shared env and HTTP helpers: `python/config.py`, `python/utils.py`
- Explorer orchestrator: `python/run_all.py`
- Genie explorer: `python/11_genie.py`

Notes:
- `run_all.py` now includes the Genie explorer
- `11_genie.py` now reads `GENIE_DEFAULT_SPACE_ID` from the shared env config and skips cleanly when it is not set
