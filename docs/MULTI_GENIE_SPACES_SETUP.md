# Multi-Genie Spaces Setup

This project has a repeatable Databricks CLI provisioning path for the
multi-space demo. The active demo PBIP is `PBI/DwD_PBI_Demo.pbip` (the older
`SampleSuperStoreHSE.pbip` was retired in Session 50, but the workspace,
schema, and Genie space IDs below remain valid — only the .pbip wrapper
moved).

## Workspace

- Host: `https://dbc-f88d29ce-4aa2.cloud.databricks.com`
- Warehouse: `6510da50329f1e85`
- UC schema: `workspace.databrickspractice`
- Genie folder: `/Users/onerkm@gmail.com/genie-star-experiment`

## Genie Spaces

| Visual tab | Proxy profile | Genie space | Space ID |
|---|---|---|---|
| Primary | `hse` | Sample Super Store HSE | `01f13d2bcd0a1be2a333d78bca0911b6` |
| Sales | `sales` | Sample Superstore - Sales Performance | `01f13fe275b515608abb4182d0a37373` |
| Customer + Returns | `customer` | Sample Superstore - Customer and Returns | `01f13fe2c42f13c4a8f80254aab32c0f` |
| Targets + HSE | `ops` | Sample Superstore - Targets Fulfillment HSE | `01f13fe2ca67114cbe3d056765823125` |

## UC Objects

Provisioned by [sql/03_multispace_genie_views.sql](../sql/03_multispace_genie_views.sql):

| Object | Purpose | Grain |
|---|---|---|
| `sample_customer_experience_monthly` | Synthetic survey, complaints, NPS, churn risk | region x segment x month |
| `sample_fulfillment_hse_monthly` | Synthetic delayed shipments, near misses, incidents, risk | region x category x month |
| `vw_genie_sales_performance` | Sales/profit/margin analysis | order line item |
| `vw_genie_customer_returns` | Returns + synthetic CX metrics | order line item enriched with monthly CX |
| `vw_genie_targets_fulfillment_hse` | Targets + fulfillment + HSE-style metrics | region x category x month |
| `dwd_ai_chat_history` | Chat history and feedback capture | one row per completed assistant answer |

The synthetic metrics are deterministic and derived from Sample Superstore
dimensions/time grains. They are safe demo data and do not represent real HSE,
customer, or incident records.

## Chat History And Feedback

The visual can store completed assistant answers and user feedback in:

`workspace.databrickspractice.dwd_ai_chat_history`

For per-user retrieval, bind a Power BI measure to the visual's **User Identity
(for history)** data role. The recommended measure is:

```DAX
Current User UPN = USERPRINCIPALNAME()
```

The proxy enforces the default retrieval rule:

- normal users see only rows where `viewer_user_key` equals their bound user identity
- roles named `author`, `admin`, `administrator`, `owner`, `superuser`, `super-user`, or `developer` can request all history from the visual's author view

This proxy rule protects the visual interface. If you expose the history table
directly to report consumers, add Unity Catalog row filters before granting
broad `SELECT`.

## Provisioning

Run from the repo root:

```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\Provision-MultiGenieSpaces.ps1
```

The script:

1. Deploys the UC tables/views.
2. Creates or updates the three Genie spaces.
3. Writes `docs/multispace-genie-spaces.json`.
4. Writes local `proxy/config.json` with `default`, `hse`, `sales`, `customer`, and `ops` profiles.

`proxy/config.json` is intentionally gitignored because it contains a Databricks
token for local development. Re-run with `-RotateProxyToken` to generate a fresh
7-day local proxy token.

## PBIP Wiring

`SampleSuperStoreHSE.Report/definition/pages/d1e2f3a4b5c607d8e9f0/visuals/ffeeeeddccbbaa998877/visual.json`
has multi-space mode enabled:

- Primary profile: `hse`
- Space 2: `sales`
- Space 3: `customer`
- Space 4: `ops`
- Connection mode: `proxy`
- Proxy URL: `http://127.0.0.1:8787`

Restart the local proxy after provisioning:

```powershell
cd proxy
node server.js
```

Expected health profiles:

```json
["sales", "default", "customer", "hse", "ops"]
```

## Smoke Checks

Validated on 2026-04-24:

- `sample_customer_experience_monthly`: 560 rows
- `sample_fulfillment_hse_monthly`: 573 rows
- `vw_genie_sales_performance`: 9,994 rows
- `vw_genie_customer_returns`: 9,994 rows
- `vw_genie_targets_fulfillment_hse`: 573 rows
- New Genie spaces completed proxy conversations for `sales`, `customer`, and `ops`.
