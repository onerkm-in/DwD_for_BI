# Handover Document - Databricks Genie AI Assistant for Power BI

> Version: 2026-03-24
> Project root: `D:\Working_Folder\Projects\Databricks_Explore`
> Status: Historical handover. For the current MVP workflow, use `README.md`, `docs/README.md`, and `docs/reviews/VERIFICATION_REPORT.md`.

References later in this document to a `Connection` tab, `Test Connection`, or `Ask selection` describe the earlier March 2026 UI and are preserved for history, not as the current operator workflow.

---

## 1. Current Solution

This project contains a Power BI custom visual that lets report users ask Databricks Genie questions from inside a report.

Current product direction:
- Direct Databricks connection by default, with optional proxy/local gateway override
- React-based custom visual
- Guided exploration plus chat in a single in-report surface
- Format-pane configuration rather than a dedicated in-app connection tab
- Power BI filters and visible bound context are used automatically
- Guided selectors can apply report filters when enabled
- A privacy toggle can disable report-context sharing with Genie

This is intentionally simpler than the earlier concept. Full proxy-mode UI complexity and extra builder tabs were removed, but a lightweight proxy override has now been added back because it is useful for Power BI Desktop reliability and local testing.

---

## 2. Important Security Note

Do not store live tokens in this repository, in this handover, or in source defaults.

Use the Power BI format pane to enter:
- Databricks Workspace URL
- Access Token
- Genie Space ID
- Genie View Fields

If the token must be shared for testing, use a secure channel outside this repository.

---

## 3. Key Paths

```text
D:\Working_Folder\Projects\Databricks_Explore\
|-- HANDOVER.md
|-- SampleSuperStoreAnalysis.pbip
|-- SampleSuperStoreAnalysis.Report\
|-- SampleSuperStoreAnalysis.SemanticModel\
|-- genieChatVisual\
|   |-- src\
|   |   |-- contextBuilder.ts
|   |   |-- genie.ts
|   |   |-- settings.ts
|   |   `-- visual.tsx
|   |-- style\
|   |   `-- visual.less
|   |-- capabilities.json
|   |-- pbiviz.json
|   |-- package.json
|   |-- tsconfig.json
|   `-- dist\
|       `-- genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5.1.0.0.0.pbiviz
|-- 11_genie.py
|-- config.py
|-- utils.py
|-- requirements.txt
`-- run_all.py
```

Notes:
- The active visual project folder is `genieChatVisual` (lower camel case), not `GenieChatVisual`.
- The main visual entry file is now `visual.tsx`, not `visual.ts`.

---

## 4. Current Visual Architecture

### Runtime flow

1. Power BI renders the custom visual.
2. The visual reads format-pane settings.
3. The visual reads visible context from the Power BI `DataView`.
4. The visual builds a context string from:
   - bound dimensions
   - bound measures
   - current filtered state / selection state
   - optional domain guidance text
5. The visual sends the request either:
   - directly to Databricks Genie, or
   - through a proxy/local gateway if `API Base URL Override` is configured
6. The response is shown in the chat interface.

### UI structure

The React UI has only two tabs:
- `Connection`
  - connection status
  - setup instructions
  - optional domain guidance
  - current Power BI context preview
  - field validation status
- `End User Interface`
  - quick prompts
  - session summary
  - validation warning if needed
  - chat thread
  - input box
  - `Ask selection`
  - `Send`
  - collapsed session trace
  - collapsed generated SQL
  - thumbs up / thumbs down feedback
  - comment capture when thumbs down is chosen

### Main files

- `genieChatVisual/src/visual.tsx`
  - React UI
  - chat state
  - request orchestration
  - formatting model integration
- `genieChatVisual/src/genie.ts`
  - Databricks Genie REST client
  - start conversation
  - send message
  - poll for final answer
- `genieChatVisual/src/contextBuilder.ts`
  - converts Power BI `DataView` into user-facing and Genie-facing context
- `genieChatVisual/src/settings.ts`
  - Power BI format-pane cards and settings mapping
- `genieChatVisual/style/visual.less`
  - tokenized UI styling
- `genieChatVisual/capabilities.json`
  - data roles
  - format-pane object definitions
  - web access allowlist

---

## 5. Current Format Pane Settings

The visual exposes a real `Genie Settings` card in the Power BI format pane.

Current settings:
- `Step 1 - Databricks Workspace URL`
- `Optional - API Base URL Override`
- `Step 2 - Access Token`
- `Step 3 - Genie Space ID`
- `Validation - Genie View Fields`
- `Appearance - Dark Mode`
- `Validation - Show Generated SQL`
- `Developer Mode - Show Setup And Reasoning Tools`

Important note:
- `Developer Mode` is still present as a toggle, but the UI remains intentionally simple.
- `Optional - API Base URL Override` now supports local or hosted proxy usage such as `http://127.0.0.1:8787`.

---

## 6. Current Matching and Context Behavior

### What affects the context

The visual is designed so that Power BI context drives the answer.

In practice, the assistant uses:
- fields bound to the visual
- current report filtering reflected in the visual `DataView`
- current selection state when highlights are available
- optional domain guidance entered in the Connection tab

### Field validation

The visual compares:
- assigned Power BI field names
- configured `Genie View Fields`

If no assigned field matches the configured Genie field list, the UI shows a warning.

Current limitation:
- this is local name-based validation only
- it does not fetch Genie schema automatically
- it does not perform backend similarity search

The user wanted smarter star-schema-aware similarity matching. That is still a future enhancement, not part of the current build.

---

## 7. What Is Working

- Power BI visual builds successfully (zero TypeScript errors)
- React UI renders inside the custom visual
- Format pane settings are exposed properly via FormattingSettingsModel
- Databricks direct-mode request flow uses XMLHttpRequest (not fetch) for PBI Desktop compatibility
- Optional proxy-mode request flow works through `API Base URL Override`
- Conversation start/send/poll flow is implemented
- Context building from Power BI DataView is implemented
- Field validation warning is implemented
- Test Connection button validates Databricks reachability from inside PBI Desktop
- Ask Selection directly sends the question (previously only pre-filled the text box)
- Live Genie progress states are surfaced during polling
- Session trace is captured per answer
- Generated SQL can be shown per answer
- Thumbs up / thumbs down feedback is implemented
- Thumbs down can require comment and is persisted through proxy mode
- Packaged `.pbiviz` is generated successfully

Latest packaged file:

`D:\Working_Folder\Projects\Databricks_Explore\genieChatVisual\dist\genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5.1.0.0.0.pbiviz`

---

## 8. Known Issues and Constraints

### 8.1 Failed to fetch in Power BI Desktop

This was the biggest runtime issue and has been addressed.

Root cause: Power BI Desktop custom visuals run inside a sandboxed iframe. In practice, `fetch()` was unreliable here, so the visual was moved to `XMLHttpRequest` with `WebAccess` declared. Even with that fix, Desktop policy or network restrictions can still block outbound requests.

Fix applied (2026-03-24):
- Replaced all `fetch()` calls in `genie.ts` with `XMLHttpRequest`
- Added a `testConnection()` method that validates reachability before chatting
- Added a Test Connection button in the Connection tab UI
- Error messages now include specific guidance for PBI Desktop settings

If the visual still shows a network error after rebuilding:
1. Open Power BI Desktop.
2. Go to `File -> Options and settings -> Options`.
3. Go to Security.
4. Review the security settings related to custom visuals and external web access. The exact label can vary by Power BI Desktop version and org policy.
5. Re-import the latest `.pbiviz` file.
6. Click Allow if Power BI prompts for WebAccess or external access approval.

### 8.2 Direct mode is simpler but less portable

The current build is still optimized for direct mode first, but it now includes a lightweight proxy override.

Tradeoff:
- simpler author setup
- harder in locked-down enterprise environments

Current practical fallback:
- use `Optional - API Base URL Override`
- point it at a local or hosted proxy
- keep the rest of the visual workflow unchanged

### 8.3 WebAccess allowlist is still static

`capabilities.json` contains an allowlist for Databricks domains.

If the target Databricks host pattern changes, the visual may need:
- `capabilities.json` update
- rebuild
- repackage

Current build intent:
- AWS workspaces via `*.cloud.databricks.com` and broader `*.databricks.com`
- Azure workspaces via `*.azuredatabricks.net`
- local and proxy testing via `localhost` and `127.0.0.1`

### 8.4 Trace and SQL visibility are diagnostic only

The visual can now expose:
- Genie status transitions such as `ASKING_AI`, `PENDING_WAREHOUSE`, `EXECUTING_QUERY`, `COMPLETED`
- returned SQL when Genie includes it

Important limitation:
- this is operational visibility only
- it does **not** expose private model chain-of-thought

### 8.5 Feedback persistence depends on backend capture

The visual now includes:
- thumbs up
- thumbs down
- required comment on thumbs down

Current persistence:
- proxy mode stores feedback locally through the proxy
- direct mode without a backend does not provide durable feedback capture

### 8.6 Some Power BI recommended features are still missing

`pbiviz package` reports optional improvements such as:
- keyboard navigation
- high contrast
- tooltips
- context menu
- selection across visuals
- landing page
- rendering events
- localization

These are not blocking packaging, but they matter for maturity and marketplace readiness.

---

## 9. How to Build

```powershell
cd D:\Working_Folder\Projects\Databricks_Explore\genieChatVisual
npm install
npx tsc -p tsconfig.json --noEmit
npm run package
```

Expected output:

`D:\Working_Folder\Projects\Databricks_Explore\genieChatVisual\dist\genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5.1.0.0.0.pbiviz`

Notes:
- Packaging currently succeeds even though `pbiviz` prints certificate and optional-feature warnings.
- Those warnings are not currently blocking the build.

Cross-platform sandbox preparation:

```bash
cd /path/to/Databricks_Explore
node ./scripts/new-powerbi-sandbox.mjs --skip-build
```

Windows helper remains available:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\New-PowerBISandbox.ps1 -SkipBuild
```

---

## 10. How to Test in Power BI Desktop

1. Open `D:\Working_Folder\Projects\Databricks_Explore\SampleSuperStoreAnalysis.pbip`
2. Import the packaged visual from:
   `D:\Working_Folder\Projects\Databricks_Explore\genieChatVisual\dist\genieChatVisual87799D3556EA4890BCBE3FF9F9A095F5.1.0.0.0.pbiviz`
3. Add the visual to a report page.
4. Bind at least one field, for example:
   - dimension: `Country` or `Category`
   - measure: `Sales`
5. Open the visual format pane.
6. Expand `Genie Settings`.
7. Fill:
   - `Step 1 - Databricks Workspace URL`
   - `Optional - API Base URL Override` if using a local or hosted proxy
   - `Step 2 - Access Token`
   - `Step 3 - Genie Space ID`
   - `Validation - Genie View Fields`
8. Go to `2. End User Interface`.
9. Ask a question.
10. If needed, expand `Session trace`.
11. If enabled, expand `Generated SQL`.
12. Submit thumbs up / thumbs down feedback.

Recommended smoke tests:
- no selection + broad summary question
- selected chart point + `Ask selection`
- with matching Genie view fields configured
- with intentionally mismatched Genie view fields to confirm warning behavior
- with proxy mode via `http://127.0.0.1:8787`
- with `Show Generated SQL` enabled
- thumbs down with comment to verify feedback capture

---

## 11. Quick Start for Report Authors

If someone only needs the shortest path to a working report, use this:

1. Import the latest `.pbiviz` file into Power BI Desktop.
2. Place the visual on the canvas.
3. Bind at least one business field and one metric if available.
4. Open `Format visual -> Genie Settings`.
5. Fill:
   - workspace URL
   - optional API base URL override for local/proxy mode
   - access token
   - Genie Space ID
   - Genie View Fields
6. Open the `Connection` tab inside the visual.
7. Use `Test Connection`.
8. If it passes, move to `2. End User Interface`.
9. Ask a business question.

Recommended minimum binding:
- one dimension such as `Country`, `Category`, or `Region`
- one measure such as `Sales`, `Profit`, or `Quantity`

Without bound fields, the assistant can still run, but the Power BI grounding will be weaker.

---

## 12. Troubleshooting Matrix

### Symptom: `Request failed` or network error

Most likely causes:
- Power BI Desktop internet access for custom visuals is blocked
- workspace URL is wrong
- direct browser-to-Databricks requests are blocked and a proxy is needed
- machine cannot reach Databricks
- token is invalid or expired

What to do:
1. Use `Test Connection` in the `Connection` tab.
2. Re-check the workspace URL format.
3. If the host is reachable outside Power BI but the visual still errors before any HTTP status is shown, try the API base URL override with a local or hosted proxy.
4. Re-check the token when running direct mode.
5. Review Power BI Desktop security settings.
6. Re-import the latest `.pbiviz` after changing security settings.

### Symptom: direct mode fails but proxy mode works

Most likely cause:
- Power BI Desktop blocked the browser request before any HTTP response came back

What to do:
1. Start the local proxy:
   `node .\scripts\genie-proxy.mjs --port=8787`
2. Set `Optional - API Base URL Override` to:
   `http://127.0.0.1:8787`
3. Keep workspace URL, token, and Genie Space ID configured.
4. Retry `Test Connection`.

### Symptom: feedback buttons appear but nothing is stored

Most likely causes:
- direct mode is being used without backend persistence
- proxy was not restarted after proxy code changes

What to do:
1. Run the proxy locally.
2. Use `API Base URL Override`.
3. Check output file:
   `D:\Working_Folder\Projects\Databricks_Explore\outputs\genie-feedback.jsonl`

### Symptom: `Genie Settings` is missing in the format pane

Most likely causes:
- old visual package still imported
- old visual instance still on canvas

What to do:
1. Remove the visual from the canvas.
2. Remove the imported custom visual if needed.
3. Re-import the latest packaged `.pbiviz`.
4. Add a fresh instance to the report.

### Symptom: field validation warning says no match found

Most likely causes:
- `Genie View Fields` not filled
- Power BI field names differ from Genie field names
- current validation is exact-ish normalized name matching only

What to do:
1. Fill `Validation - Genie View Fields`.
2. Use the actual Genie metric-view field names.
3. Expect mismatches where Power BI naming and Genie naming differ materially.

### Symptom: chat UI loads but answer quality is weak

Most likely causes:
- no fields bound to the visual
- weak report context
- no domain guidance for business-specific rules

What to do:
1. Bind useful dimensions and measures.
2. Add concise domain guidance in the `Connection` tab if needed.
3. Test with a report selection and then use `Ask selection`.

---

## 13. Databricks Genie API Notes

The direct client is implemented in `genieChatVisual/src/genie.ts`.

High-level flow:

```text
POST   /api/2.0/genie/spaces/{spaceId}/start-conversation
POST   /api/2.0/genie/spaces/{spaceId}/conversations/{conversationId}/messages
GET    /api/2.0/genie/spaces/{spaceId}/conversations/{conversationId}/messages/{messageId}
```

Polling continues until the message completes or fails.

The visual expects Genie to return:
- answer text
- optional SQL
- status/error information

The UI now maps intermediate statuses into friendlier progress text such as:
- `Asking AI`
- `Waiting for SQL warehouse`
- `Running SQL query`

---

## 14. Current Design Standards Applied

The recent UI pass moved the visual toward:
- clarity over decoration
- fewer tabs and less builder noise
- tokenized styling
- better empty states
- better focus on the final interaction surface
- no manual filter editor

The visual still needs more refinement to feel truly polished in tight Power BI tiles, but it is much simpler than earlier versions.

---

## 15. Recommended Next Improvements

If work continues, this is the suggested priority order:

1. Harden proxy architecture for real environments
   - hosted deployment
   - auth between visual and proxy
   - durable feedback storage
2. Unify Power BI embedded identity with Genie access policy
3. Improve security model for RLS and persona enforcement
4. Improve compact tile UX
   - better behavior in short visual containers
5. Add keyboard navigation and accessibility improvements
6. Improve field matching
   - synonyms
   - fuzzy matching
   - optional schema lookup
7. Add richer answer rendering
   - better SQL presentation
   - optional table/chart rendering when Genie returns structured results
8. Clean up remaining text encoding artifacts in older non-visual source files if they resurface in exported logs or comments

---

## 16. Architecture Direction For RLS And Persona Access

This became an important design topic after the initial visual build.

Current truth:
- the visual sends visible Power BI context to Genie
- that improves grounding and relevance
- but it is **not** a secure substitute for Databricks-side row-level security

Important distinction:
- Power BI RLS controls what the report visual can see
- Databricks Genie runs under the Databricks token or proxy identity used for the API call
- therefore Power BI RLS does not automatically become Databricks enforcement

Recommended direction for the real embedded product:

1. React host application authenticates the end user.
2. Backend determines:
   - user identity
   - persona
   - Power BI dataset roles
   - Databricks access policy
3. Backend embeds Power BI using the correct effective identity / dataset role payload.
4. The same backend exposes a Genie proxy.
5. The visual calls the proxy, not Databricks directly.
6. The proxy enforces persona / row / domain policy server-side before calling Databricks.

Why this direction is recommended:
- avoids duplicating AD group logic across tools
- keeps secrets and policy decisions out of the visual
- allows one policy source for both Power BI embed and Genie access
- supports audit logging, SQL capture, feedback capture, and future approval flows

Practical implication:
- passing visible filters from Power BI is useful for relevance
- but secure RLS and persona-based access should be enforced in the backend proxy or in Databricks for the effective user / persona

Potential future model:
- Power BI roles remain the report-layer access mechanism
- backend maps user -> persona -> allowed domains / filters / capabilities
- proxy injects mandatory restrictions and blocks disallowed requests
- Databricks access becomes user-aware or persona-aware

Examples of persona controls:
- executive: summary only, no raw detail export
- regional manager: restricted to region scope
- analyst: SQL visible, broader diagnostics allowed
- field sales: only own territory and limited drillthrough

---

## 17. Resume Checklist for the Next Developer or Agent

1. Read this file first.
2. Open the active visual project at:
   `D:\Working_Folder\Projects\Databricks_Explore\genieChatVisual`
3. Confirm the latest package exists in `dist\`.
4. Review:
   - `src/visual.tsx`
   - `src/settings.ts`
   - `src/genie.ts`
   - `src/contextBuilder.ts`
   - `capabilities.json`
   - `scripts/genie-proxy.mjs`
5. If changing UI or settings, rebuild with:
   - `npx tsc -p tsconfig.json --noEmit`
   - `npm run package`
6. Refresh the sandbox copy with either:
   - `node ./scripts/new-powerbi-sandbox.mjs --skip-build`
   - or the PowerShell helper on Windows
7. Re-import the new `.pbiviz` into Power BI Desktop before testing.
8. If direct mode fails, test proxy mode before rewriting the request layer.

---

## 18. Final Status on 2026-03-24

As of 2026-03-24 (latest session):
- React visual in place with FormattingSettingsModel (proper format pane)
- All API calls use XMLHttpRequest (not fetch) for PBI Desktop compatibility
- Test Connection button added to Connection tab
- Ask Selection now sends directly instead of pre-filling
- Format pane fixed and working
- TypeScript compiles with zero errors
- Package builds successfully
- Genie API verified live via Python test (ASKING_AI -> PENDING_WAREHOUSE -> EXECUTING_QUERY -> COMPLETED)
- Handover updated to match the codebase

Later same-day updates:
- optional proxy/local gateway path added back through `Optional - API Base URL Override`
- localhost proxy implemented in `scripts/genie-proxy.mjs`
- local proxy verified on `http://127.0.0.1:8787/health`
- generated SQL display remains supported
- collapsed session trace added to UI
- multilingual prompt behavior tightened: English by default, answer in the user language when asked
- thumbs up / thumbs down feedback added
- thumbs down requires comment
- feedback persistence implemented through proxy to:
  `D:\Working_Folder\Projects\Databricks_Explore\outputs\genie-feedback.jsonl`
- architecture direction documented for embedded React host + Power BI roles + backend-enforced Genie policy
