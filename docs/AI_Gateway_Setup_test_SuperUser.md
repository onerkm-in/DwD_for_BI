# Databricks AI Gateway MCP Setup - test_SuperUser

This project uses Databricks Unity AI Gateway to govern the managed MCP server
for the HSE Genie space.

## Gateway Details

- Naming prefix: `test_SuperUser`
- Workspace: `https://dbc-f88d29ce-4aa2.cloud.databricks.com`
- Workspace ID: `7474646467214591`
- AI Gateway MCP page:
  `https://dbc-f88d29ce-4aa2.cloud.databricks.com/ml/ai-gateway/mcp?o=7474646467214591`
- Genie space ID: `01f13d2bcd0a1be2a333d78bca0911b6`
- Managed MCP URL:
  `https://dbc-f88d29ce-4aa2.cloud.databricks.com/api/2.0/mcp/genie/01f13d2bcd0a1be2a333d78bca0911b6`

## Verified MCP Tools

The managed Genie MCP server exposes:

- `query_space_01f13d2bcd0a1be2a333d78bca0911b6`
- `poll_response_01f13d2bcd0a1be2a333d78bca0911b6`

The Power BI custom visual now has a `Gateway (MCP)` connection mode that calls
those tools directly through Databricks MCP.

## Gateway PBIP

Use:

`test_SuperUser_Gateway.pbip`

The report reuses `SampleSuperStoreHSE.SemanticModel` and preconfigures the
Genie visual with:

- Connection Mode: `Gateway (MCP)`
- Workspace URL: `https://dbc-f88d29ce-4aa2.cloud.databricks.com`
- Genie Space ID: `01f13d2bcd0a1be2a333d78bca0911b6`
- API Base URL: blank
- Assistant Profile: blank
- SQL Warehouse ID: blank
- Access Token: blank

The access token is intentionally blank so no Databricks PAT is stored in source
control. Fill it in from Power BI Desktop only when testing direct Gateway mode.

## Notes

- Managed MCP access is governed by Unity AI Gateway.
- Users still need access to the underlying Genie space.
- Gateway mode stores a token in the report file if a PAT is entered in Power BI
  Desktop. For shared/published reports, prefer the Databricks App/proxy path
  once Git-backed deployment is complete.
