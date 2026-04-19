# Genie for Power BI — Report Author Guide

## Quick Start

1. Add the **Genie for Power BI** visual to your report canvas
2. Configure the Databricks connection in the format pane (Workspace URL, proxy or token)
3. Optionally bind **Dimensions**, **Measures**, and **User Role** to enrich the assistant's context

---

## Data Field Bindings

The visual has three field wells you can drag columns/measures into:

| Field Well | Required? | Purpose |
|---|---|---|
| **Dimension (for context)** | Optional | Business dimensions (Region, Product, Segment). Lets the assistant explain answers in the context of selected or filtered data |
| **Measure (for context)** | Optional | KPIs and metrics (Sales, Profit, Margin). Lets the assistant reference actual numbers when answering |
| **User Role (dynamic)** | Optional | A DAX measure that returns the viewer's persona. Drives the visual's UX per user |

---

## Dynamic User Roles

### What it does

The **User Role** field controls the visual's behaviour for each viewer:

- **Welcome subtitle** adapts to the role
- **Analyst** mode auto-enables SQL and trace panels
- The role label is sent to Genie with every question, so the AI adapts its language, depth, and recommendations to the audience

### Built-in roles with tailored subtitles

| Role value | Experience |
|---|---|
| `executive` | Board-ready summaries, top risks, top opportunities |
| `manager` | Guided-first business exploration (default) |
| `analyst` | SQL, table, and trace views enabled automatically |
| `frontline` | Action-oriented investigations with practical next steps |

### Custom roles

You can use **any value** — e.g. `cfo`, `ops`, `sales-rep`, `warehouse-lead`. The visual passes it to Genie as-is, and the AI adapts its response style. Custom roles get a generic subtitle.

---

## How to Set Up Dynamic User Roles

### Step 1 — Create a Roles table

In your semantic model, create a table that maps users to roles:

| Email | Role |
|---|---|
| `alice@contoso.com` | executive |
| `bob@contoso.com` | analyst |
| `carol@contoso.com` | frontline |

> **Tip:** Enable Row-Level Security (RLS) on this table so each user can only see their own row.

### Step 2 — Create a DAX measure

```dax
UserRole =
VAR CurrentUser = USERPRINCIPALNAME()
VAR MatchedRole =
    LOOKUPVALUE(
        Roles[Role],
        Roles[Email], CurrentUser
    )
RETURN
    IF(ISBLANK(MatchedRole), "manager", MatchedRole)
```

This returns `"manager"` as a safe default if the user isn't in the Roles table.

### Step 3 — Bind the measure

Drag the `UserRole` measure into the visual's **User Role (dynamic)** field well.

That's it — each viewer now gets a personalised experience automatically.

---

## Embedded Reports (Service Principal + External IdP)

When a Power BI report is **embedded** in a custom web app (Power BI Embedded / App-Owns-Data), users typically sign in through an external identity provider (Okta, Azure Entra ID, Ping, etc.) rather than Power BI directly. The app then uses a **Service Principal** to generate an embed token on behalf of the viewer.

### How it works

```
User signs in → Okta / Entra ID / external IdP
  → Your app resolves the user's identity and role
    → App calls Power BI REST API with Service Principal
      → Embed token includes EffectiveIdentity (username + RLS role)
        → Power BI enforces RLS → DAX functions see the injected identity
```

In this flow:

- `USERPRINCIPALNAME()` returns whatever your app passes as `username` in the embed token's effective identity
- `CUSTOMDATA()` returns any extra string your app passes in the `customData` field
- RLS roles filter the data so the viewer only sees their permitted rows

### Option A — Use CUSTOMDATA (simplest for embedded)

Your app already knows the user's role from the IdP claims (e.g. Okta group, Entra ID app role). Pass it as `customData` in the embed token:

```json
{
  "datasets": ["<dataset-id>"],
  "identities": [{
    "username": "alice@contoso.com",
    "roles": ["Viewers"],
    "datasets": ["<dataset-id>"],
    "customData": "executive"
  }]
}
```

Then use a simpler DAX measure:

```dax
UserRole = CUSTOMDATA()
```

This avoids needing a Roles lookup table entirely — the app injects the role at embed time.

### Option B — Use the Roles table with injected username

If you prefer to keep role mapping inside the semantic model, use the same `LOOKUPVALUE` approach from the standard setup. The embed token passes the user's email as `username`, and `USERPRINCIPALNAME()` returns it:

```json
{
  "identities": [{
    "username": "alice@contoso.com",
    "roles": ["Viewers"],
    "datasets": ["<dataset-id>"]
  }]
}
```

The DAX measure from Step 2 works unchanged — `USERPRINCIPALNAME()` resolves to `"alice@contoso.com"`, which looks up the role from the Roles table.

### Option C — Map IdP groups to RLS roles

If your IdP (Okta, Entra ID) already assigns users to groups like `Executives`, `Analysts`, `Frontline`:

1. Create matching RLS roles in the semantic model
2. Your app maps the IdP group to the RLS role name when generating the embed token
3. Pass the role name via `customData`

```dax
UserRole =
IF(
    NOT ISBLANK(CUSTOMDATA()),
    CUSTOMDATA(),
    "manager"
)
```

### Which approach to use

| Scenario | Recommended approach | DAX function | Needs Roles table? |
|---|---|---|---|
| **Standard PBI Service / Desktop** | Roles table + USERPRINCIPALNAME | `USERPRINCIPALNAME()` | Yes |
| **Embedded — app knows the role** | CUSTOMDATA | `CUSTOMDATA()` | No |
| **Embedded — roles in semantic model** | Roles table + injected username | `USERPRINCIPALNAME()` | Yes |
| **Embedded — IdP group mapping** | CUSTOMDATA from IdP claim | `CUSTOMDATA()` | No |

### Universal measure (works in both standard and embedded)

If your report needs to work in **both** standard and embedded modes, combine both functions:

```dax
UserRole =
VAR FromCustomData = CUSTOMDATA()
VAR FromLookup =
    LOOKUPVALUE(
        Roles[Role],
        Roles[Email], USERPRINCIPALNAME()
    )
RETURN
    IF(
        NOT ISBLANK(FromCustomData),
        FromCustomData,
        IF(NOT ISBLANK(FromLookup), FromLookup, "manager")
    )
```

This checks `CUSTOMDATA()` first (embedded), then falls back to the Roles table lookup (standard), then defaults to `"manager"`.

> **Key point:** The visual doesn't need to know *how* the role was resolved. It just reads the value from the bound measure. All the identity plumbing happens outside the visual — in the embed token, IdP, and RLS layer.

---

## Fallback Behaviour

If **no measure is bound** to the User Role field well, the visual defaults to `manager`.

Priority order:

```
1. User Role measure (data-driven, per viewer)  →  used if bound
2. Hard default                                  →  "manager"
```

---

## Privacy Controls

| Setting | Effect |
|---|---|
| **Send Report Context To Genie** = ON | Dimensions, measures, filters, and domain guidance are sent with each question |
| **Send Report Context To Genie** = OFF | Only the typed question and optional domain guidance are sent. PBI data stays local |

The visual **always** redacts detected email addresses and phone numbers from context before sending, regardless of this toggle.

---

## Connection Modes

| Mode | When to use | Setup |
|---|---|---|
| **Proxy mode** | Recommended for teams. Tokens stay server-side | Set **API Base URL** to your proxy (e.g. `http://localhost:8787`). Optionally set **Assistant Profile** if the proxy has multiple named profiles |
| **Direct mode** | Quick testing with a single Genie space | Set **Workspace URL**, **Access Token** (PAT), and **Genie Space ID** directly |

> **Tip:** If the proxy only has a `"default"` profile, leave **Assistant Profile** blank — the proxy uses it automatically. You only need to set a profile name when the proxy serves multiple workspaces or Genie spaces (e.g. `"sales"`, `"hr"`, `"finance"`).

### Proxy authentication

The proxy supports two authentication modes:

| Method | When to use | Setup |
|---|---|---|
| **PAT (Personal Access Token)** | Quick start, dev/test | Set `token` in `config.json` profile |
| **Azure Managed Identity / Service Principal** | Production, token rotation | Leave `token` blank or remove it. Install `@azure/identity` in the proxy (`npm install @azure/identity`). The proxy automatically uses `DefaultAzureCredential` |

When no PAT is configured, the proxy falls back to Azure Identity automatically — no code changes needed. This supports:
- **Managed Identity** (when proxy runs on Azure App Service, AKS, Azure VM)
- **Service Principal** (via `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_CLIENT_SECRET` environment variables)
- **Azure CLI** (`az login` — for local development)

---

## Developer / Troubleshooting

Enable **Developer Mode** in the format pane to access:

- Context diagnostics (what data the visual sees)
- Generated SQL inspection (**Show SQL**)
- Routing/orchestration traces (**Show Trace**)
- Configuration issue warnings

These are off by default so they don't distract business users.

---

## Future Release Items

The following capabilities are planned for future releases:

### Telemetry and Analytics

Anonymous usage tracking to measure adoption and inform product decisions:

- **Questions asked** — count per session, per role, per Genie space
- **Response times** — P50/P95 latency from question to answer
- **Role distribution** — which user modes are most active
- **Feedback sentiment** — thumbs up/down ratios over time
- **Error rates** — failed Genie calls, timeouts, configuration issues
- **Session depth** — average questions per conversation

Telemetry will be opt-in and privacy-respecting (no PII, no question content). Implementation options include Azure Application Insights, a lightweight proxy-side counter log, or a Databricks-native telemetry table.

### Multi-Space Routing (Single Workspace)

Today the visual connects to **one Genie space per conversation**. When a single Databricks workspace contains multiple Genie spaces (e.g. IT, Sales, Ops, HR, Accounts), the proxy can already route to any of them via named profiles in `config.json`. Future enhancements will make this smarter:

**Role-based routing** — The proxy will use the viewer's `userMode` (from the bound User Role measure) to automatically select the right Genie space:

- A `roleRouting` map in `config.json` will map roles to profiles, e.g. `"sales-analyst" → "sales"`, `"executive" → "enterprise"`
- Executives automatically route to a unified enterprise space (backed by a UNION ALL view across departments)
- Specialists automatically route to their domain-specific space (with tailored Genie instructions)
- Report authors only need to bind the User Role measure — no profile selection in the format pane

**Implementation approach:**

| Layer | What |
|---|---|
| **Data** | A unified Unity Catalog view (`enterprise.vw_all_metrics`) that unions department views, plus per-department views for specialist spaces |
| **Genie** | An enterprise space for cross-department questions, plus per-department spaces with domain-specific instructions |
| **Proxy** | A `roleRouting` config that maps `userMode` values to profile names (~10 lines of code) |
| **Visual** | No changes — the existing `userMode` payload is already sent with every request |

**Key insight:** Within a single workspace, all data lives in the same Unity Catalog. Cross-department federation is best solved at the **data layer** (unified views) rather than the agent layer (fan-out queries). Genie generates SQL against whichever view it's pointed at — the routing just picks the right space for the audience.

### Supervisor Agent Pattern (Multi-Workspace)

For scenarios involving multiple Databricks workspaces or true cross-space intelligence, the Mosaic AI Agent Framework's **supervisor/helper agent** pattern is the target architecture:

- A **supervisor agent** (deployed as a Model Serving endpoint) receives the user's question and decides which specialist Genie spaces to query
- Each Genie space is registered as a **tool** the supervisor can invoke
- The supervisor LLM handles routing ("Which departments does this question involve?"), schema alignment, aggregation logic, and answer synthesis
- The proxy routes to the supervisor endpoint instead of a Genie space — the visual and format pane remain unchanged
- Unity Catalog governance applies to every tool call

This is distinct from simple fan-out because the supervisor **reasons about the question** — it queries only the relevant spaces, understands that margins shouldn't be summed, and produces a coherent narrative from multiple results.

### Localization (i18n)

All user-facing strings are currently hardcoded in English. Future localization will:

- Extract all UI strings (header, subtitles, button labels, error messages, status text) into resource files
- Leverage the Power BI Localization Manager (already instantiated but unused)
- Support locale-aware number and date formatting
- Allow role subtitle customization per language
- Target languages: English, Spanish, French, German, Portuguese, Japanese, Chinese (Simplified)
