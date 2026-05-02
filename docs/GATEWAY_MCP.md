# Gateway (MCP) — Setup + Implementation Gap

> Last consolidated: 2026-05-02 (Session 53 — merged from `AI_Gateway_Setup_test_SuperUser.md` + `GATEWAY_MCP_GAP.md`).
> Status: 🔴 Not yet wired end-to-end. Demo page `pg_genie_gateway` exists with experimental marker. Workspace details below are the verified test target.

This document captures **(1)** the workspace + MCP details needed to exercise the Gateway path end-to-end and **(2)** the implementation gap that a focused follow-up session needs to close. Land it on its own branch — the work touches `genie.ts` core methods and must not destabilise the Direct or Proxy paths.

---

## Part 1 — Workspace + MCP setup (test_SuperUser)

This project uses Databricks Unity AI Gateway to govern the managed MCP server for the HSE Genie space.

### Gateway details

- Naming prefix: `test_SuperUser`
- Workspace: `https://dbc-f88d29ce-4aa2.cloud.databricks.com`
- Workspace ID: `7474646467214591`
- AI Gateway MCP page: `https://dbc-f88d29ce-4aa2.cloud.databricks.com/ml/ai-gateway/mcp?o=7474646467214591`
- Genie space ID: `01f13d2bcd0a1be2a333d78bca0911b6`
- Managed MCP URL: `https://dbc-f88d29ce-4aa2.cloud.databricks.com/api/2.0/mcp/genie/01f13d2bcd0a1be2a333d78bca0911b6`

### Verified MCP tools

The managed Genie MCP server exposes:

- `query_space_01f13d2bcd0a1be2a333d78bca0911b6`
- `poll_response_01f13d2bcd0a1be2a333d78bca0911b6`

The Power BI custom visual now has a `Gateway (MCP)` connection mode that is intended to call those tools directly through Databricks MCP (see Part 2 for the gap that prevents this end-to-end today).

### Gateway PBIP

Use `test_SuperUser_Gateway.pbip`. The report reuses `SampleSuperStoreHSE.SemanticModel` and preconfigures the Genie visual with:

- Connection Mode: `Gateway (MCP)`
- Workspace URL: `https://dbc-f88d29ce-4aa2.cloud.databricks.com`
- Genie Space ID: `01f13d2bcd0a1be2a333d78bca0911b6`
- API Base URL: blank
- Assistant Profile: blank
- SQL Warehouse ID: blank
- Access Token: blank

The access token is intentionally blank so no Databricks PAT is stored in source control. Fill it in from Power BI Desktop only when testing direct Gateway mode.

### Notes

- Managed MCP access is governed by Unity AI Gateway.
- Users still need access to the underlying Genie space.
- Gateway mode stores a token in the report file if a PAT is entered in Power BI Desktop. For shared/published reports, prefer the Databricks App/proxy path once Git-backed deployment is complete.

---

## Part 2 — Implementation gap

### Current state

| Layer | Reality | What works | What's broken |
|---|---|---|---|
| Visual `connectionMode` enum | `"gateway"` is a valid value in `ConnectionMode` | yes | n/a |
| Visual `getBaseUrl()` | Returns `${apiBaseUrl}/assistant` for non-supervisor, non-direct modes | n/a | Gateway should NOT go through the proxy |
| Visual `genie.ts` request methods | No `isGatewayMode()` branch in `startConversation`, `sendMessage`, `waitForMessageWithProgress`, `testConnection`, `getHome` | n/a | Every request silently routes to the proxy `/assistant/...` path |
| `connectionMatrix.ts` | Validity matrix correctly says Gateway = Genie single only | yes | n/a |
| `capabilities.json` WebAccess | `*.azuredatabricks.net`, `*.cloud.databricks.com`, `*.databricks.com` already allowlisted | yes | n/a |
| Demo page | `pg_genie_gateway` with banner saying "experimental / WIP" | yes | n/a |
| Smoke / live test | None — Gateway has never been driven end-to-end through the new SetupEditFlow | n/a | n/a |

### Why this is high-risk

1. **MCP uses a different request shape**: JSON-RPC `tools/call` envelope, not Genie REST `/spaces/{id}/start-conversation`. The visual currently knows neither.
2. **MCP response shape is different**: doesn't have the same `attachments[].text.content` Genie REST returns. The BUG-003 client-side mirror (`extractAnswerText`) does NOT apply.
3. **MCP poll status enums are different**: `progressVocab.describeGenieStatus` doesn't recognise them. New mappings or a Gateway-specific status path is needed.
4. **No local test server**: MCP can only be exercised against a real Databricks workspace with the AI Gateway feature enabled.

### Implementation plan (recommended)

Land in 3 phases, each behind the existing `experimental / WIP` page so a partial implementation doesn't block other work.

#### Phase A — Isolated Gateway request path

- Add `isGatewayMode()` predicate to `GenieClient`.
- Add `gatewayRequest<T>(method, path, body)` helper modelled on `directRequest` but using the MCP base URL: `${host}/api/2.0/mcp/genie/{spaceId}`.
- Branch every public method (`testConnection`, `getHome`, `startConversation`, `sendMessage`, `waitForMessageWithProgress`) on `isGatewayMode()` so Direct and Proxy paths stay untouched.
- `getProfiles`, `submitFeedback`, `saveHistory`, `getHistory`, `evaluateConfidence` — silently no-op (same as Direct mode).
- Status pill: add a dedicated "Gateway (experimental)" mode label.

#### Phase B — MCP envelope translation

- New `gatewayWrap(payload)` that produces the JSON-RPC envelope:
  ```json
  { "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": { "name": "query_space_<spaceId>", "arguments": { "input": "..." } } }
  ```
- New `extractGatewayAnswer(response)` that reads the MCP response shape (likely `result.content[0].text` or similar — verify against the live workspace).
- New `describeGatewayStatus(status)` in `progressVocab.ts` for the MCP-specific poll states. Do NOT add these to `describeGenieStatus` — keep them namespaced so a future status collision doesn't cascade.

#### Phase C — End-to-end smoke

- Update `pg_genie_gateway` visual instance with real (locally-filled) Workspace + PAT + Space ID.
- Run a real question. Record the request + response pair in this document under "Verified envelopes".
- Drop the `(experimental)` marker on the page banner once the smoke passes.
- Add 4-6 vitest cases for the new helpers (envelope round-trip, status mapping, response parsing).

### Reference material

- The managed MCP URL pattern is: `https://{workspace}/api/2.0/mcp/genie/{spaceId}`
- Verified MCP tools (per Part 1): `query_space_<spaceId>`, `poll_response_<spaceId>`

### Hard regression-risk gates

When a Gateway implementation lands, the PR must NOT:

- Change `extractAnswerText` (BUG-003 client-side mirror — Direct mode depends on it).
- Modify the core mappings in `describeGenieStatus` (Chat + Insights surfaces depend on the existing keys).
- Touch the `connectionMatrix` validity table (Gateway is correctly already disabled for non-Genie-single backends).
- Add new public methods to `GenieClient` without a vitest case for each.

### Verified envelopes

(Empty — populate after Phase C live test.)
