# UniBridge AI for Power BI — Architecture & Cost Design

> **Audience:** stakeholders, IT decision-makers, security reviewers, cloud architects, anyone evaluating whether to deploy this.
> **Length:** 5 pages. Page 1 is the one-pager (read alone for the gist). Pages 2-5 are optional deep dives — pick what your role needs.
> **Format:** Mermaid + Markdown — renders in GitHub natively, exports to PDF via `pandoc` or VS Code print.
> **Last updated:** 2026-05-04

---

## Page 1 — Architecture at a Glance

```mermaid
flowchart TB
    subgraph USER["👤 STAKEHOLDER LAYER · $0 marginal cost"]
        U[Executive / Analyst / Manager<br/>opens an existing PBI report]
    end

    subgraph PBI["📊 POWER BI LAYER · $0 marginal · already licensed"]
        R[Power BI Report<br/>Desktop · Service · Embedded]
        V[<b>Custom Visual</b> .pbiviz<br/>━━━━━━━━━━━━━━━<br/>📈 AI Insights tab<br/>💬 Chat tab<br/>⚙️ Setup tab in-visual]
        R --> V
    end

    subgraph NET["🔐 NETWORK LAYER"]
        D[aiproxy.yourcompany.com<br/>HTTPS · TLS managed by App Service]
    end

    subgraph AZ["☁️ AZURE INFRASTRUCTURE · ~$33/month total"]
        P[<b>UniBridge AI Proxy</b><br/>App Service B1 · $13/mo<br/>━━━━━━━━━━━━━━━<br/>Auth: PAT / SP / OBO<br/>Profile router · Rate limit<br/>Audit log · CORS bypass]
        K[Azure Key Vault<br/>$3/mo · SP secrets]
        I[App Insights<br/>$10/mo · monitoring]
        S[Storage Account<br/>$2/mo · logs]
        P -.reads secrets.-> K
        P -.emits logs.-> I
        P -.archives.-> S
    end

    subgraph DB["🧱 DATABRICKS · existing org spend"]
        G[Genie Spaces<br/>NL → SQL]
        SUP[Mosaic AI Supervisor<br/>optional · multi-space fusion]
        UC[Unity Catalog<br/>RLS · OLS · grants]
        SW[SQL Warehouse<br/>~$0.002 per question]
        G --> UC
        SUP --> G
        UC --> SW
    end

    U --> R
    V -->|XHR · question + filter context| D
    D --> P
    P -->|Service Principal OAuth| G
    P -->|optional| SUP
    SW -->|narrative + SQL + result rows| P
    P -->|JSON response| D
    D -->|streamed back| V

    style USER fill:#e8f4f8,stroke:#1976d2,color:#000
    style PBI fill:#fff3e0,stroke:#f57c00,color:#000
    style NET fill:#fce4ec,stroke:#c2185b,color:#000
    style AZ fill:#e8f5e9,stroke:#388e3c,color:#000
    style DB fill:#f3e5f5,stroke:#7b1fa2,color:#000
    style V fill:#bbdefb,stroke:#0d47a1,color:#000,stroke-width:3px
    style P fill:#a5d6a7,stroke:#1b5e20,color:#000,stroke-width:3px
```

### One-line value proposition

> **Drop one .pbiviz into any existing Power BI report. Stakeholders get AI grounded in their dashboards' real data, with zero per-seat licensing.**

### What you get

| Capability | Where it lives | Cost |
|---|---|---|
| Natural-language Q&A inline next to charts | Custom visual | $0 |
| Auto-generated AI Insights (5-section pipeline) | Custom visual + Genie | $0 + Databricks compute |
| Multi-space fan-out across 2-9 Genie spaces | Custom visual + Proxy | $0 + Databricks compute |
| Mosaic AI Supervisor (cross-domain synthesis) | Proxy + Databricks endpoint | $0 + Databricks compute |
| Section H SQL governance (CTE preamble + forbidden tables) | Custom visual | $0 |
| Unity Catalog RLS / OLS enforcement | Databricks | already paid |
| Per-viewer SSO | ❌ not feasible inside PBI sandbox | requires Tier C upgrade |

### The 60-second pitch

```
Stakeholder asks question in dashboard
          ↓
Visual passes filter context + question to proxy
          ↓
Proxy authenticates as Service Principal, routes to Genie
          ↓
Genie writes SQL (governed by Unity Catalog) and runs it
          ↓
Visual renders answer inline, stakeholder asks the next one
```

**No new tool to learn. No new login. No leaving the dashboard. No per-user license.**

---

## Page 2 — Cost & Scale

### Cost components broken down (50 stakeholders, ~10 questions/user/day)

```mermaid
pie title "Where the $5,000/year actually goes (50 users)"
    "Databricks Genie compute (already paid)" : 2400
    "Internal admin (~0.05 FTE)" : 2000
    "Azure App Service B1" : 156
    "App Insights" : 120
    "Egress bandwidth" : 60
    "Key Vault" : 36
    "Log storage" : 24
```

### Per-user cost curve as you scale

```mermaid
xychart-beta
    title "Per-user/year cost vs deployment size"
    x-axis "Users" [50, 250, 500, 1000, 2500, 5000, 10000]
    y-axis "USD/user/year" 0 --> 200
    bar [196, 100, 80, 70, 64, 65, 62]
```

### Detailed cost ladder

| Stakeholders | Total Year-1 cost | $/user/year |
|---:|---:|---:|
| **50** | **$5K-10K** | **$100-200** |
| 250 | $25K | $100 |
| 500 | $40K | $80 |
| 1,000 | $70K | $70 |
| 2,500 | $160K | $64 |
| **5,000** | **$323K** | **$65** |
| 10,000 | $625K | $62 |

### The honest reframe — incremental cost only

If you exclude Databricks compute (already in existing IT budget), **the new money you spend per user collapses fast**:

| Stakeholders | Incremental cost (proxy + admin only) | New $/user/year |
|---:|---:|---:|
| 50 | $7,400 | $148 |
| 500 | $25,000 | $50 |
| 1,000 | $40,000 | $40 |
| **5,000** | **$33,000** | **$7** |
| 10,000 | $50,000 | **$5** |

> **At 5,000 users, you're spending $7/user/year of new money to put AI inline next to every chart in every dashboard.**

### Cost line-items in detail (50-user deployment)

| Component | Annual cost | What it is |
|---|---:|---|
| Custom visual `.pbiviz` | **$0** | Open / internal — distributed as a file, no licensing |
| Azure App Service B1 (proxy host) | $156 | $13/mo — single instance comfortably handles ~50 concurrent users |
| Azure Key Vault Standard | $36 | $3/mo — stores Service Principal client_id + secret |
| Application Insights (Basic) | $120 | $10/mo — proxy observability; can be skipped for $0 |
| Storage Account (logs + audit) | $24 | $2/mo — proxy logs and audit trail |
| Azure egress bandwidth | $60 | ~5 GB/mo of JSON to Databricks at $0.087/GB |
| Custom domain + TLS | $0 | App Service Managed Certificate is free |
| **Subtotal: Azure infrastructure** | **$396** | **~$33/mo total** |
| | | |
| Databricks Genie compute | ~$2,400 | 50 users × 10 q/day × 250 days × ~$0.002/query (Small SQL warehouse). **Already on existing Databricks bill** — not new spend. |
| Databricks Workspace + Unity Catalog | $0 marginal | Already paid (assumed pre-existing) |
| Service Principal | $0 | Free in Databricks |
| | | |
| Implementation (one-time, Year 1 only) | $0-2,000 | Half-day deploy by 1 engineer; or $0 if you already have an Azure admin |
| Internal admin (ongoing) | ~$2,000-5,000 | ~0.05 FTE — proxy is stateless, mostly self-running |
| | | |
| **TOTAL Year 1** | **~$5,000-10,000** | **$100-200/user/year** |
| **TOTAL Year 2+** | **~$5,000-8,000** | **$100-160/user/year** |

### Why the cost flattens at scale

Three structural reasons:

1. **Proxy is stateless** — one Azure App Service instance comfortably serves thousands. B1 → S2 → P1V3 covers 50 → 5,000 → 50,000 users.
2. **Databricks compute is shared** — the SQL warehouse runs queries; it doesn't care how many users initiated them. Cost grows with total queries/sec, not unique user count.
3. **Admin doesn't scale linearly** — one part-time engineer can run the proxy for tens of thousands of users.

> ⚠️ **The numbers above assume a single-BU deployment on B1.** Enterprise deployment with multiple BUs uses a federated topology and Premium-tier App Service — see **Page 5 — Enterprise Deployment Topology** for the multi-BU cost structure.

---

## Page 3 — Security Tier Ladder

```mermaid
flowchart LR
    subgraph A["🛡️ TIER A · QUICKSTART"]
        direction TB
        A1[Shared PAT in config.json]
        A2[Every viewer = same identity]
        A3[Prompt-layer scoping only]
        A4[Section H CTE + forbidden cols]
        A1 --> A2 --> A3 --> A4
    end

    subgraph B["🔒 TIER B · PRODUCTION"]
        direction TB
        B1[Service Principal + OAuth M2M]
        B2[Rotatable secrets · auditable]
        B3[Unity Catalog RLS + masks]
        B4[Section H + Section C governance]
        B5["{{role}} viewer-role surrogate"]
        B1 --> B2 --> B3 --> B4 --> B5
    end

    subgraph C["🔐 TIER C · COMPLIANCE / SSO"]
        direction TB
        C1[PBI Embedded sidecar app]
        C2[Per-viewer Entra OAuth]
        C3[Proxy v2 with OBO token exchange]
        C4[UC current_user policies]
        C5[Per-viewer audit trail]
        C1 --> C2 --> C3 --> C4 --> C5
    end

    A -->|when SP + UC budget approved| B
    B -->|when compliance gate fires| C

    style A fill:#fff3e0,stroke:#f57c00,color:#000
    style B fill:#c8e6c9,stroke:#1b5e20,color:#000,stroke-width:3px
    style C fill:#bbdefb,stroke:#0d47a1,color:#000
```

### What each tier delivers, head-to-head

| Capability | Tier A (PAT) | Tier B (SP) | Tier C (SSO) |
|---|:-:|:-:|:-:|
| Identity audit (Databricks knows who) | service PAT only | Service Principal | **per-viewer** |
| UC row filters work per-viewer | ❌ | ❌ (per-SP only) | ✅ |
| UC column masks work per-viewer | ❌ | ❌ (per-SP only) | ✅ |
| Forbidden columns / read-only enforcement | ✅ (prompt-layer) | ✅ | ✅ |
| Section H CTE preamble + `{{role}}` injection | ✅ | ✅ | ✅ |
| Rotatable secrets | ❌ (PAT) | ✅ | ✅ |
| Per-viewer compliance audit (SOC 2 Type II) | ❌ | partial | ✅ |
| Drop-in deployment to existing PBI report | ✅ | ✅ | ❌ (needs host page) |
| **Code work to ship** | ✅ done | **3-4 days proxy upgrade** | **3-4 weeks rebuild** |
| **Per-customer setup time** | 30 min | 2-4 hours | 1-2 days |

### When to pick which tier

| You need... | Pick... |
|---|---|
| A demo, internal POC, or single-team dashboard | **Tier A** |
| Production rollout to your enterprise (95% of cases) | **Tier B** |
| SOC 2 Type II, HIPAA, multi-tenant SaaS, per-viewer audit | **Tier C** |

### The strategic insight

> The visual codebase is identical across all three tiers. **You only swap the proxy auth mode.** That means an org can start at Tier A on Friday, graduate to Tier B by next Friday, and only invest in Tier C when a paying customer with a compliance gate forces it.

---

## Page 4 — Caveats, Limits & What Doesn't Work

### Honest caveats (we're not hiding these)

| Limitation | Why | Workaround |
|---|---|---|
| **No real per-viewer SSO inside the visual** | PBI sandbox blocks `window.parent`, blocks fetch, blocks any host-context API that exposes the viewer's identity to visual JS. Hard Microsoft constraint. | Tier C — rebuild as PBI Embedded sidecar app where the host page owns the OAuth token. |
| **`{{role}}` is a surrogate, not real identity** | The visual reads a DAX measure that returns the viewer's role. A malicious report author could mint claims for any role. | Acceptable for trusted-author enterprise BI (standard PBI trust model). Unacceptable for untrusted-viewer SaaS. |
| **AI Insights through Supervisor mode is slow** | Each of 3 Insights stages × supervisor (4-space fan-out + synthesis) = 3.5+ minutes total, often hits ECONNRESET. | Use a single Genie space profile (e.g. `sales`) for AI Insights. Reserve Supervisor for Chat tab cross-domain Q&A. |
| **PBI Desktop visual sandbox blocks `fetch`** | Microsoft chose XHR-only. | `genie.ts` uses `XMLHttpRequest` throughout — never replace with fetch. |
| **No per-viewer rate limiting** | Proxy rate-limits by IP, not by viewer (visual can't see viewer). | Tier C unlocks per-user rate limits via OBO identity. |
| **No usage analytics per stakeholder** | Same root cause — we can't identify viewers. | Aggregate proxy-side metrics by profile / endpoint, not by user. |
| **`fetch` is blocked, so streaming responses are emulated** | XHR doesn't support modern streaming. Supervisor uses NDJSON over XHR's `progress` event. | Works, but not as elegant as native SSE/EventSource. |
| **SQL formatter ships in the bundle (~40-80 KB)** | Lazy-loading not yet implemented. | Polish backlog item — not a blocker. |
| **CATEGORY PROFITABILITY occasionally returns assumption-only** | Genie LLM variability — sometimes outputs heading + assumption line and stops. Even with strengthened AMBIGUITY-RESOLUTION CONTRACT in Wave 20. | Re-run; second run usually succeeds. Wave 22+ may add post-process detection + auto-retry. |
| **Visual cannot enforce DML rejection — only warn** | Genie + UC enforce SQL execution. Visual can only flag DML in the response text. | Use UC SELECT-only grants on the SP — that's the actual enforcement. |

### What's NOT included in the cost numbers

The cost lines above are the operational reality of running this stack in your tenant. Costs that would only apply in specific scenarios:

| Scenario | Additional cost |
|---|---|
| External-customer-facing SaaS deployment (rare for internal BI) | SOC 2 Type I audit: ~$20K-40K one-time |
| ISO 27001 certification (if procurement demands it) | ~$30K-80K depending on scope |
| Penetration testing of the proxy (annual, recommended for production) | ~$5K-15K |
| Disaster recovery — multi-region App Service + Key Vault replication | Roughly doubles the Azure infra line (~$33/mo → ~$66/mo) |
| 24/7 on-call rotation for the proxy | Roughly $50K-100K/year if outsourced; $0 if folded into existing platform team |

For internal-only deployment with normal business-hours operation: **none of the above apply** and the headline cost is what you actually pay.

### What's still on the roadmap

| Wave | Item | Effort | Status |
|---|---|---|---|
| 19 | Runtime scope injection (forbidden cols, row filter, read-only) | Done | ✅ shipped |
| 20 | Setup field preview badge fix + CATEGORY PROFITABILITY prompt | Done | ✅ shipped |
| 21 | Section H SQL Configuration (CTE + forbidden tables + role injection) | Done | ✅ shipped |
| 22 | Tier B proxy upgrade — OAuth M2M / Service Principal | 3-4 days | ✅ shipped Session 60 (Wave 28) |
| 23 | sql-formatter lazy load (~40-80 KB savings) | 1 day | 📋 polish |
| 24 | Adaptive Genie poll backoff (currently fixed 2s) | 1 day | 📋 polish |
| 25 | Compact mode CSS media-query fallback | 1 day | 📋 polish |
| 26 | OpenAI / Bedrock backends made analytics-grade (SQL grounding) | 2 weeks | 📋 expansion |
| Tier C | PBI Embedded sidecar for true SSO | 3-4 weeks | 📋 wait for compliance trigger |

### Open known issues (from latest live testing)

- Setup modal vertical-text overflow when running inside narrow PBI panels — fixed in Wave 20, awaiting your live re-test confirmation.
- Supervisor mode for AI Insights times out on ~20% of runs (3.5-minute pipeline).
- ECONNRESET / ENOTFOUND from the proxy when the network is interrupted mid-stage — surfaces as "AI Insights failed" with no recovery beyond user retry.

### What this design intentionally does NOT do

- **Does NOT replace your existing WebApp + PBI Embedded portal.** Position both side-by-side: WebApp = governed central portal for analysts; visual = inline AI for the other 90% of users.
- **Does NOT ship with vendor-issued compliance attestations.** No pre-printed SOC 2 / HIPAA badge on the box — those are work products you commission if your procurement demands them. Tier B + UC enforcement gets you 80% of the way there for internal use; Tier C closes the rest.
- **Does NOT promise zero ongoing maintenance.** Proxy needs updates when Databricks API changes, dependencies need patching, monitoring needs review. Budget ~0.05 FTE indefinitely.

---

## Page 5 — Enterprise Deployment Topology

For anything beyond a single business unit, the right pattern is **federated**: one central platform team owns the proxy code + CI/CD pipeline, each BU runs its own deployment of that code with its own secrets and Databricks workspace.

### Topology decision matrix

| Pattern | When to use | Trade-off |
|---|---|---|
| **Single centralized proxy** | One BU · single Databricks workspace · <500 users · single sensitivity tier | Cheapest infra; single point of failure; one BU's misbehavior affects everyone |
| **Federated per-BU proxies** ★ | 2+ BUs · independent Databricks workspaces or sensitivity tiers · 500-50,000 users | Independent failure domains; per-BU autonomy; ~Nx infra cost; needs CI/CD discipline |
| **Multi-region multi-tenant** | Global org · data residency requirements (EU/US/APAC isolation) · 50,000+ users | Highest cost; required for GDPR / data localization; ~3-5x federated cost |

> ★ **Recommended default for enterprise.** Single centralized only makes sense for single-BU deployments. Multi-region is overkill until data residency is a hard requirement.

### Federated topology (the recommended pattern)

```mermaid
flowchart TB
    subgraph PLATFORM["🛠 CENTRAL PLATFORM TEAM (owns code + pipeline)"]
        REPO[Single Git Repo<br/>proxy/ source code]
        CI[Azure DevOps Pipeline<br/>or GitHub Actions<br/>build · test · deploy]
        REPO --> CI
    end

    subgraph SHARED["🌐 SHARED INFRA (org-wide)"]
        FD[Azure Front Door · Standard<br/>WAF · DDoS · TLS termination<br/>routes by hostname]
        LA[Azure Log Analytics Workspace<br/>centralized logs · SIEM feed]
        FD -.logs.-> LA
    end

    subgraph BU1["🏢 BU 1 — Sales (own deployment)"]
        AS1[App Service P1V3<br/>aiproxy.sales.contoso.com]
        KV1[Key Vault<br/>SP secrets for Sales]
        AI1[App Insights<br/>Sales-only metrics]
        AS1 -.reads.-> KV1
        AS1 -.emits.-> AI1
        AI1 -.export.-> LA
    end

    subgraph BU2["🏢 BU 2 — HR (own deployment)"]
        AS2[App Service P1V3<br/>aiproxy.hr.contoso.com]
        KV2[Key Vault<br/>SP secrets for HR]
        AI2[App Insights<br/>HR-only metrics]
        AS2 -.reads.-> KV2
        AS2 -.emits.-> AI2
        AI2 -.export.-> LA
    end

    subgraph BU3["🏢 BU 3 — Finance (own deployment)"]
        AS3[App Service P1V3<br/>aiproxy.finance.contoso.com]
        KV3[Key Vault<br/>SP secrets for Finance]
        AI3[App Insights<br/>Finance-only metrics]
        AS3 -.reads.-> KV3
        AS3 -.emits.-> AI3
        AI3 -.export.-> LA
    end

    subgraph DB["🧱 DATABRICKS (each BU may have its own workspace)"]
        D1[Sales Workspace<br/>Genie + UC]
        D2[HR Workspace<br/>Genie + UC]
        D3[Finance Workspace<br/>Genie + UC]
    end

    CI -->|deploys to all 3| AS1
    CI -->|deploys to all 3| AS2
    CI -->|deploys to all 3| AS3

    FD --> AS1
    FD --> AS2
    FD --> AS3

    AS1 -->|SP OAuth| D1
    AS2 -->|SP OAuth| D2
    AS3 -->|SP OAuth| D3

    style PLATFORM fill:#fff3e0,stroke:#f57c00,color:#000
    style SHARED fill:#e8f5e9,stroke:#388e3c,color:#000
    style BU1 fill:#e3f2fd,stroke:#1976d2,color:#000
    style BU2 fill:#fce4ec,stroke:#c2185b,color:#000
    style BU3 fill:#f3e5f5,stroke:#7b1fa2,color:#000
    style DB fill:#fff9c4,stroke:#f9a825,color:#000
```

### Why federated wins at enterprise

| Concern | Single Central | Federated |
|---|---|---|
| Blast radius when proxy crashes | **All BUs go dark** | Only the affected BU |
| One BU's rate-limit spam | Affects everyone | Contained to the offender |
| Different Databricks workspaces per BU | Central proxy needs creds for all | Each proxy only knows its own |
| Different sensitivity tiers (some Tier A, some Tier B/C) | Forces strictest profile on everyone | Each BU runs its appropriate tier |
| Audit ownership | Murky cross-BU access | Each BU owns its own logs + secrets |
| Upgrade coordination | "Everyone agrees together = nobody upgrades" | Early adopters move fast; laggards catch up later |
| Compliance scope | Whole proxy is in scope for any BU's audit | Only the BU under audit is in scope |
| **Infra cost** | 1× | ~N× (where N = BU count) |

The ~N× infra multiplier is the only real downside. At enterprise scale it's negligible vs the operational gains.

### Committed platform stack (no ambiguity)

For each per-BU proxy deployment:

| Component | Specific Azure SKU | Monthly cost | Why this exact thing |
|---|---|---:|---|
| **Compute** | **Azure App Service Premium v3 (P1V3)** | $165 | Auto-scale, deployment slots (blue/green), VNet integration, sustained connections, predictable latency |
| **Secrets** | **Azure Key Vault (Standard)** | $3 | SP client_id + secret + proxy shared keys; managed identity from App Service for read access |
| **Observability** | **Azure Application Insights (workspace-based)** | $20-50 | Per-request tracing, dependency map, alerting; cost varies with log volume |
| **Edge security** | **Azure Front Door Standard** (shared across BUs) | $35 base + $0.01/10K requests | WAF, DDoS protection, TLS termination, health probing, regional failover |
| **Centralized logs** | **Azure Log Analytics Workspace** (shared) | ~$50-200/month | All BU proxy logs aggregated for SIEM / security review |
| **CI/CD** | **Azure DevOps Pipelines** OR **GitHub Actions** | Free tier covers most | Build-once, deploy-to-all-BUs |
| **Storage** | **Azure Storage Account (LRS)** | $5 | Audit log archive |
| **Bandwidth** | **Egress to Databricks** | $10-30 | Scales with question volume per BU |

**Per-BU monthly cost: ~$200-280**
**Per-BU annual cost: ~$2,400-3,400**

Shared (Front Door + Log Analytics) ÷ BUs = roughly $100/mo amortized

### What is NOT in the stack (and why)

| Service | Why we don't use it |
|---|---|
| **❌ Azure Functions** | Cold starts (2-10s) break the chat UX; max execution timeout (5-10 min Consumption / 60 min Premium) is risky for long Genie polls; streaming over long-lived XHR isn't a Functions strength |
| **❌ Azure Container Apps** | Overkill for a stateless Express app; App Service Premium gives the same capability with less operational complexity |
| **❌ Azure Kubernetes Service** | Massive operational overhead for a single-container service; only consider if you're already running an AKS platform team |
| **❌ Azure API Management** | Useful eventually for org-wide API governance, but adds latency and cost without solving anything Front Door doesn't already cover |
| **❌ Cosmos DB / SQL DB** | Proxy is stateless by design — no DB needed; chat history goes to Databricks, not the proxy |

### Enterprise cost example — 5 BUs, ~5,000 total users

| Component | Annual cost |
|---|---:|
| 5× per-BU proxies (App Service P1V3 + Key Vault + App Insights + Storage) | $12K-17K |
| Shared Front Door | $1K |
| Shared Log Analytics | $1K-3K |
| CI/CD pipeline | $0 (free tier) |
| Implementation (one-time, 5 BU rollout) | $10K-20K |
| Central platform team (~0.25 FTE for 5-BU operation) | $25K-40K |
| **Subtotal: enterprise infra + ops** | **$49K-81K** |
| Databricks Genie compute (5 BUs × 1K users × 10 q/day × $0.002) | ~$240K |
| **TOTAL Year 1, 5 BUs / 5K users** | **~$289K-321K** |
| **Per-user/year, fully loaded** | **~$58-64** |

The proxy infra is ~17-25% of the total. The rest is Databricks compute (already in existing IT budget). **Per-user incremental cost: ~$10-16/year of NEW money** to bring AI to every dashboard across 5 BUs.

### Migration path: small → enterprise

You don't need to start federated. The federation pattern is a graduation, not a starting point.

```mermaid
flowchart LR
    A[Day 1<br/>Single B1 proxy<br/>1 BU · 50 users] --> B[Month 3<br/>Add 2nd BU<br/>spin up 2nd App Service<br/>~$280/mo more]
    B --> C[Month 6<br/>Add Front Door<br/>centralize logs to LA<br/>add CI/CD pipeline]
    C --> D[Year 1<br/>5 BUs federated<br/>shared platform team<br/>~$50-80K/yr proxy ops]
    D --> E[Year 2+<br/>Multi-region<br/>only if data residency forces it]

    style A fill:#c8e6c9,stroke:#1b5e20,color:#000
    style D fill:#bbdefb,stroke:#0d47a1,color:#000
    style E fill:#ffe0b2,stroke:#e65100,color:#000
```

Same proxy code at every step. You're just changing where it runs and how many copies.

---

## Quick reference card (print this)

```
╔═══════════════════════════════════════════════════════════╗
║  UniBridge AI for Power BI — One-Glance Summary           ║
╠═══════════════════════════════════════════════════════════╣
║                                                            ║
║  WHAT IT IS:  Custom .pbiviz that puts Databricks Genie   ║
║               inline in any existing PBI report           ║
║                                                            ║
║  COST:        Single BU (B1):  ~$33/mo Azure infra        ║
║               Per-BU enterprise (P1V3): ~$200-280/mo      ║
║               Year-1 at 50 users (1 BU):    ~$5K-10K     ║
║               Year-1 at 5K users (5 BUs):   ~$289K-321K  ║
║               ~75% of total is Databricks compute         ║
║               (already in existing IT budget)             ║
║                                                            ║
║  SECURITY:    A) Quickstart PAT (demo)                    ║
║               B) Service Principal + UC (production) ★    ║
║               C) PBI Embedded SSO (compliance-grade)      ║
║                                                            ║
║  DEPLOYMENT:  30 min for first stakeholder                ║
║               Hours for any new team after that           ║
║                                                            ║
║  KEY LIMIT:   No per-viewer SSO inside the sandbox        ║
║               (Tier C upgrade required for that)          ║
║                                                            ║
║  WHEN NOT:    Multi-tenant SaaS · per-viewer SOC 2 audit  ║
║                                                            ║
╚═══════════════════════════════════════════════════════════╝
```

---

## How to share this document

| Audience | Recommended view |
|---|---|
| Executive sponsor | Page 1 only (one-pager) + Quick Reference Card |
| Finance reviewer | Page 1 + Page 2 (cost) + Page 5 (enterprise topology cost) |
| Security reviewer | Page 1 + Page 3 (security tiers) + Page 4 (caveats) + Page 5 (federated audit boundaries) |
| Cloud / platform architect | Page 1 + Page 5 (enterprise topology + committed Azure SKUs) |
| IT deployment team | All 5 pages + the Recommended Security Setup section in `REPORT_AUTHOR_GUIDE.md` |
| Engineering peer review | All 5 pages + `CLAUDE.md` + `HANDOVER.md` |

### Exporting

```bash
# To PDF (requires pandoc + a LaTeX engine)
pandoc docs/ARCHITECTURE_DESIGN.md -o ARCHITECTURE_DESIGN.pdf --from gfm

# To PNG diagrams (one per Mermaid block)
# Use the Mermaid Live Editor: https://mermaid.live
# Or VS Code extension "Markdown Preview Mermaid Support"

# Print directly from VS Code
# Cmd/Ctrl+Shift+V → File → Print → Save as PDF
```

---

*This document is the source of truth for the deployment story. If you find a number that doesn't match what's in `REPORT_AUTHOR_GUIDE.md` or `CLAUDE.md`, this file wins — those should be updated to match.*
