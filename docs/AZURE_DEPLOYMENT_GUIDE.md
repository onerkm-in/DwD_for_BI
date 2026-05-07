# Azure App Service Deployment Guide — PepPulse Proxy

> Step-by-step ready-to-paste commands to host the PepPulse proxy in Azure on the **F1 free tier** (zero cost) using your existing Azure subscription.
>
> **Estimated time:** 15-20 minutes once you're in Cloud Shell.
>
> **Cost:** $0/month on F1 (Free) tier. Container sleeps after 20 min idle; cold-start banner in the visual already handles wake-up UX (cycle 6).

---

## What you'll get

| Resource | SKU | Cost |
|---|---|---|
| Resource Group `dwd-genie-demo-rg` | — | Free |
| App Service Plan `dwd-genie-asp` | F1 Linux | $0/mo |
| App Service `dwd-genie-proxy-<suffix>` | Node 20 LTS | $0/mo |
| System-assigned Managed Identity | — | Free |
| Key Vault `dwd-kv-<suffix>` | Standard | First 10K ops/mo free |
| App Insights (optional) | Free tier 5GB/mo | Free |

**Total monthly cost:** $0 for steady-state demo / dev use.

---

## Configuration model — the layered precedence (Wave 36)

Connection details (workspace host, PAT, Genie space ID) can come from THREE places. The proxy resolves them in this priority order:

| Layer | Where | Trust | Who can change |
|---|---|---|---|
| 1 (highest) | **Azure env vars / Key Vault** (via `proxy/config.json` populated from Key Vault) | 🔒🔒🔒 | Ops team only |
| 2 | **Local `proxy/config.json`** | 🔒🔒 | Anyone with server file access |
| 3 (lowest) | **Visual Setup tab** (sent as `X-Databricks-*` headers per request) | 🔒 | Anyone with the .pbix |

**The rule:** higher-trust source wins. Lower-trust source can FILL IN missing fields when allowed.

The `PROXY_INLINE_CREDENTIALS_MODE` env var controls how lower layers can contribute:

| Mode | Behavior | When to use |
|---|---|---|
| `off` | Visual headers ignored entirely; only server config matters | **Recommended for Azure / shared production** |
| `fallback` | Server config tried first; visual headers fill in any missing fields | Shared dev / staging where authors supply spaceId but creds stay server-side |
| `override` | Visual headers WIN over config (Wave 31 v0.1 behavior) | Local dev only — `.pbix` is the source of truth |

### Auto-default

If you don't set `PROXY_INLINE_CREDENTIALS_MODE` explicitly, the proxy picks intelligently:

- **`PROXY_SHARED_KEY` is set** OR **`WEBSITE_SITE_NAME` is present** (Azure App Service runtime indicator) → defaults to `off`
- Otherwise (local dev, anonymous mode) → defaults to `override`

This means **local-dev workflow is unchanged from Wave 31** — fill creds in Setup, they flow through. **Azure deployment is locked-down by default** — set creds in Key Vault, the .pbix can't override them.

### Why this matters for your deployment

Same `.pbix` file works in both environments without modification:
- **Locally**: visual sends X-Databricks-* headers from Setup; mode auto-defaults to `override`; works
- **Production Azure**: same visual sends the same headers, but mode auto-defaults to `off`; Azure-side Key Vault credentials are used; visual's stored creds are silently ignored
- Authors can ship a `.pbix` with no creds at all → the proxy supplies them in every environment

### Per-profile override

A profile in `config.json` can opt out of inline overrides regardless of global mode:
```json
{
  "name": "production-sales",
  "host": "...",
  "token": "...",
  "spaceId": "...",
  "acceptInlineOverride": false
}
```

When `false`, headers are ignored even if global mode is `override`. Useful for "this profile is production — don't let visuals override it."

---

## Prerequisites (already done in your earlier Cloud Shell session)

You verified:
- ✅ Subscription "Azure subscription 1" enabled
- ✅ F1 SKU available in your preferred region
- ✅ All 4 required providers Registered (Microsoft.Web / KeyVault / ManagedIdentity / OperationalInsights)

---

## Deployment — Phase 1 · Infrastructure

Open https://shell.azure.com/ in your browser and paste this single block. Edit the **first 4 lines** if you want different names or region.

```powershell
# === CONFIG ===
$REGION   = "centralindia"           # or "eastus2", "westeurope", etc.
$RG       = "dwd-genie-demo-rg"
$ASP      = "dwd-genie-asp"
$APP_BASE = "dwd-genie-proxy"

# Generate unique suffix for globally-unique names
$SUFFIX   = -join ((97..122) + (48..57) | Get-Random -Count 6 | ForEach-Object {[char]$_})
$APP      = "$APP_BASE-$SUFFIX"
$KV       = "dwd-kv-$SUFFIX"

Write-Host "Deploying:`n  App: https://$APP.azurewebsites.net`n  KV:  $KV`n  Region: $REGION"

# 1. Resource group
az group create --name $RG --location $REGION -o table

# 2. App Service plan (F1 Free, Linux)
az appservice plan create --name $ASP --resource-group $RG --sku F1 --is-linux -o table

# 3. App Service (Node 20 LTS)
az webapp create --name $APP --resource-group $RG --plan $ASP --runtime "NODE:20-lts" -o table

# 4. Enable Managed Identity
$MI_PRINCIPAL_ID = (az webapp identity assign --name $APP --resource-group $RG --query principalId -o tsv)
Write-Host "Managed Identity principalId: $MI_PRINCIPAL_ID"

# 5. Key Vault (RBAC mode + soft-delete)
az keyvault create --name $KV --resource-group $RG --location $REGION --enable-rbac-authorization true -o table

# 6. Grant MI 'Key Vault Secrets User' role
$KV_ID = (az keyvault show --name $KV --query id -o tsv)
az role assignment create --role "Key Vault Secrets User" --assignee $MI_PRINCIPAL_ID --scope $KV_ID -o table

# 7. App settings — including Wave 36 precedence lock-down
az webapp config appsettings set --name $APP --resource-group $RG --settings `
    WEBSITE_NODE_DEFAULT_VERSION="~20" `
    SCM_DO_BUILD_DURING_DEPLOYMENT="true" `
    KEY_VAULT_URI="https://$KV.vault.azure.net" `
    PROXY_INLINE_CREDENTIALS_MODE="off" `
    -o table | Out-Null
# PROXY_INLINE_CREDENTIALS_MODE="off" tells the proxy to IGNORE
# X-Databricks-* headers from the visual. Connection details come ONLY
# from Key Vault / config.json. Authors can ship .pbix files with any
# (or no) credentials in Setup — Azure ignores them.

Write-Host "`n=== INFRASTRUCTURE DONE ===" -ForegroundColor Green
Write-Host "  App URL:       https://$APP.azurewebsites.net"
Write-Host "  Key Vault URI: https://$KV.vault.azure.net"
Write-Host "  Resource grp:  $RG"
Write-Host "  MI principal:  $MI_PRINCIPAL_ID"
```

**Save the App URL** — you'll need it in Phase 3.

---

## Deployment — Phase 2 · Stash secrets in Key Vault

Still in Cloud Shell. Replace the placeholder values with your real Databricks PAT and proxy shared key.

```powershell
# Set your shared key (any random string the visual will use to gate proxy access)
$SHARED_KEY = "your-shared-key-here-change-me"
az keyvault secret set --vault-name $KV --name "PROXY-SHARED-KEY" --value $SHARED_KEY -o none

# Set the Databricks PAT
$DATABRICKS_PAT = "dapiYOUR_PAT_HERE"
az keyvault secret set --vault-name $KV --name "DATABRICKS-PAT" --value $DATABRICKS_PAT -o none

# Set the Databricks workspace host
$DATABRICKS_HOST = "https://your-workspace.cloud.databricks.com"
az keyvault secret set --vault-name $KV --name "DATABRICKS-HOST" --value $DATABRICKS_HOST -o none

# Set the Genie space ID
$GENIE_SPACE_ID = "01f1xxxxxxxxxxxxxxxxxxxxxxxxxxxx"
az keyvault secret set --vault-name $KV --name "GENIE-SPACE-ID" --value $GENIE_SPACE_ID -o none

Write-Host "Secrets stashed in Key Vault."
```

**Don't paste real secrets here — only into your Cloud Shell.**

---

## Deployment — Phase 3 · Deploy the proxy code

Two options:

### Option A — From your local machine (recommended)

On your local machine (PowerShell), in the project root:

```powershell
# 1. Build a deployment ZIP excluding dev junk
cd proxy
Compress-Archive -Path server.js, package.json, package-lock.json, lib -DestinationPath ../proxy-deploy.zip -Force
cd ..

# 2. Deploy via Azure CLI (you must be logged in: az login)
az webapp deploy `
    --resource-group dwd-genie-demo-rg `
    --name <APP_NAME_FROM_PHASE_1> `
    --src-path proxy-deploy.zip `
    --type zip
```

Replace `<APP_NAME_FROM_PHASE_1>` with the actual app name shown at the end of Phase 1 (e.g., `dwd-genie-proxy-abc123`).

App Service Linux Node runtime auto-runs `npm install` on the server when it sees `package.json`.

### Option B — From GitHub (set up once, deploy on every push)

```powershell
# In Cloud Shell — link App Service to GitHub repo
az webapp deployment source config `
    --name <APP_NAME> `
    --resource-group dwd-genie-demo-rg `
    --repo-url "https://github.com/onerkm-in/DwD_for_BI" `
    --branch main `
    --manual-integration
```

**Note:** Option B requires the proxy to be in a subdirectory the runtime can find. You may need to add a `.deployment` file at repo root pointing at the `proxy/` folder — leave this for a follow-up if Option A works.

---

## Deployment — Phase 4 · Verify

```powershell
# From any machine with curl
curl -sS https://<APP_NAME>.azurewebsites.net/health
```

Expected response:
```json
{"ok": true, "profiles": [...], "port": 8080, "configSource": "env-vars-or-keyvault", "authMode": "managed-identity"}
```

If you get the cold-start delay (15-45s on first hit), that's normal F1 behavior. Subsequent hits inside 20 min are fast.

---

## Deployment — Phase 5 · Wire the visual

In Power BI Desktop:

1. Open the visual's Format pane.
2. Set **Connection mode** to **Proxy**.
3. Set **Proxy URL** to `https://<APP_NAME>.azurewebsites.net`.
4. Set **Proxy Shared Key** to the same `$SHARED_KEY` you stashed in Key Vault.
5. (Wave 31 inline-credentials path) Optionally also fill in Workspace URL / PAT / Space ID directly in the visual — the proxy will use them via `X-Databricks-*` headers without needing them in Key Vault.

**Update WebAccess allowlist:** edit `genieChatVisual/capabilities.json` to add your `*.azurewebsites.net` host:

```json
{
  "privileges": [{
    "name": "WebAccess",
    "essential": true,
    "parameters": ["https://*.azurewebsites.net", "..."]
  }]
}
```

Re-run `.\build.ps1` and re-deploy the .pbiviz to the PBIP CustomVisuals folder.

---

## Cost monitoring

```powershell
# Check current spend
az consumption usage list --top 10 --query "[].{date:usageStart, cost:pretaxCost}" -o table

# Check F1 quota remaining (CPU minutes per day)
az webapp show --name <APP_NAME> --resource-group dwd-genie-demo-rg --query "{name:name, state:state, hostnames:enabledHostNames}" -o table
```

**F1 Free tier limits:**
- 60 CPU minutes / day (resets at midnight UTC)
- 1 GB memory
- 1 GB disk
- No "Always On" — sleeps after 20 min idle

If you exceed CPU minutes, the app returns 503 until the next reset. For demo / dev this is plenty.

---

## Tear-down (when you're done)

```powershell
az group delete --name dwd-genie-demo-rg --yes --no-wait
```

This deletes everything (RG + App Service + Key Vault + secrets). Free tier resources don't accumulate cost so this is optional cleanup, not required.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `/health` returns 503 | Cold start or CPU quota exceeded | Wait 30s; if persistent, check `az webapp log tail` |
| `/health` returns 401 | Shared key mismatch | Re-set `PROXY_SHARED_KEY` env var or Key Vault secret |
| Visual says "CORS block" | Azure host not in capabilities.json WebAccess | Add `https://*.azurewebsites.net` and rebuild |
| Visual times out on first request | Cold start (15-45s) | Wave 30 cycle 6 banner shows "Waking up the proxy…" — normal |
| Container restarts every few minutes | F1 CPU quota exceeded | Upgrade to B1 ($13/mo) for always-on |

---

## Next steps after deployment works

1. **Wave 31 inline-credentials path** — visual sends X-Databricks-Host / X-Databricks-Token / X-Genie-Space-Id headers; proxy reads from headers OR Key Vault. Eliminates `proxy/config.json` editing entirely.
2. **App Insights wiring** — add `APPLICATIONINSIGHTS_CONNECTION_STRING` env var pointing at a free-tier App Insights resource for cross-system trace correlation.
3. **Custom domain** — point a CNAME at `<APP_NAME>.azurewebsites.net` so the visual config survives App Service rename.
4. **B1 upgrade** ($13/mo) when ready for "always on" — no cold starts; demos feel instant.

---

*Compiled May 2026 alongside Wave 31 v0.1 spec.*
