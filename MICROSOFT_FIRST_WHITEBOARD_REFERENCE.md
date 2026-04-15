# Azure-Only Whiteboard Reference

Last updated: 2026-03-29
Project root: `D:\Working_Folder\Projects\Databricks_Explore`

## Purpose

This file is the working reference for solutioning and whiteboarding the next version of the Databricks + Power BI assistant. It is intentionally architecture-first and implementation-light.

Companion blueprint:

- `SOLUTION_BLUEPRINT_V1.md`

Active scope for current solutioning:

- Azure-only hosting and integration design
- Azure Databricks only
- Microsoft Entra ID for identity
- Power BI / Fabric for reporting and analytics consumption
- No AWS Databricks patterns
- No GCP Databricks patterns
- No non-Azure control-plane targets

The goal is to design a solution that is:

- As secure as possible
- As usable as possible
- As portable as possible
- Configured to produce high-quality answers
- Aligned with Azure-only enterprise constraints

This document assumes the active target ecosystem is:

- Microsoft Entra ID
- Azure Databricks
- Power BI / Microsoft Fabric
- Premium / Fabric capacity
- Azure-hosted application and proxy services

Non-Azure alternatives are out of scope for the current design.

## Executive Summary

The strongest Azure-only target is not "a standalone Power BI custom visual that talks directly to Databricks."

The strongest target is:

`Microsoft Entra user -> Azure-hosted app/proxy/orchestrator -> Power BI embedded report + Azure Databricks semantic and agent layer`

In practical terms:

- Use Azure Databricks as the governed semantic and agent backend
- Use Power BI for report consumption and interactive analytics
- Use an Azure-hosted application or secure proxy as the control plane
- Keep identity, policy, routing, and audit decisions out of the visual itself
- Treat the current `.pbiviz` visual as a useful prototype and possibly a transitional delivery vehicle, not the final security boundary

## The Main Conclusion

If security and enterprise portability are the top priorities, the long-term Azure-only recommendation is:

1. Govern KPI logic in Azure Databricks and Unity Catalog, not in prompts and not in report-only formulas.
2. Keep Power BI and Genie aligned to the same governed semantic contract.
3. Route all assistant traffic through an Azure-hosted proxy or orchestrator.
4. Prefer OAuth and on-behalf-of-user patterns over PATs for production.
5. Use Power BI embedded or an Azure-hosted shell application for the richest interactivity.
6. Use Power BI custom visuals only as an internal deployment mechanism or transitional UX layer, not as the final enterprise control surface.

## Current Repo State

The current repository already proves the concept, but it is not yet the target architecture.

What exists today:

- A Power BI custom visual project in `genieChatVisual`
- A single-space Genie client that calls `/api/2.0/genie/spaces/{spaceId}`
- A local proxy in `scripts/genie-proxy.mjs`
- A Power BI report sandbox and PBIP assets
- Supporting Python scripts for Databricks API exploration

Important current limitations:

- The visual is single-space today
- The visual uses outbound web access and `XMLHttpRequest`
- The current proxy is development-grade, not production-grade
- The visual reads report context, but it does not yet actively drive Power BI filters or bookmarks
- The current design still allows direct token handling patterns that should not survive into production

Relevant local files:

- `genieChatVisual/src/visual.tsx`
- `genieChatVisual/src/genie.ts`
- `genieChatVisual/src/settings.ts`
- `genieChatVisual/capabilities.json`
- `scripts/genie-proxy.mjs`
- `HANDOVER.md`

## Scope Lock

For the current architecture track, assume:

- Azure Databricks is the only Databricks cloud target
- Azure services are the only hosting target
- Power BI / Fabric remains the business-facing analytics surface
- Cross-cloud portability is not an MVP requirement

Out of scope for now:

- AWS Databricks
- GCP Databricks
- Multi-cloud deployment patterns
- Cloud-agnostic orchestration targets
- Non-Azure identity or hosting as the primary enterprise path

## Design Principles

These principles should govern all future design decisions.

### 1. Security Before Convenience

- No production PATs in report settings
- No long-lived secrets in Power BI visuals
- No assumption that report-layer filtering equals data-layer security
- No bypass of Databricks entitlements, Unity Catalog permissions, or Power BI role assignments

### 2. Semantic Logic Must Be Centralized

- KPI definitions belong in governed semantic assets
- Weighted calculations must be authored once and reused everywhere
- Users should not be able to accidentally change business math through ad hoc query behavior

### 3. The Assistant Must Respect Both Worlds

- Power BI controls report experience, report state, and report-layer security
- Azure Databricks controls data access, semantic logic, and AI/BI reasoning over data
- The integration layer must preserve both

### 4. The Visual Is Not the Security Boundary

- The visual is only one user interaction surface
- Policy enforcement must happen server-side and in Azure Databricks

### 5. Interactivity Should Be Intentional

- The assistant should not only answer questions
- It should also guide filters, drill paths, bookmarks, and decision flows in ways that remain explainable and reversible

## What the Platform Officially Supports

### Power BI / Fabric

- Power BI custom visuals can participate in report interactivity using selection, filters, and bookmarks.
- Power BI embedded applications can programmatically control filters, bookmarks, panes, and user state.
- Organizational visuals can be centrally deployed across the tenant, including `.pbiviz` files.
- AppSource custom visual SSO is different from internal visuals. Internal `.pbiviz` visuals should not be assumed to have the same authentication model.
- Power BI RLS applies to viewers. Admins, Members, and Contributors are not constrained by viewer-only RLS behavior in the same way.
- OLS can hide tables, columns, and metadata from unauthorized viewers.

### Azure Databricks

- Genie spaces are the API-addressable unit for conversational analytics over governed data.
- Genie spaces require Unity Catalog data and a Pro or Serverless SQL warehouse.
- Genie spaces can be curated with instructions, example SQL, and knowledge-store context.
- Agent mode in Genie provides richer multi-step reasoning, but it is still UI-only and not API-callable today.
- Agent Bricks Supervisor Agent can coordinate Genie spaces, agent endpoints, Unity Catalog functions, and MCP servers and expose a downstream endpoint.
- Unity Catalog supports multiple complementary access models:
  - Privileges and ownership
  - Workspace-level restrictions
  - ABAC using governed tags and centralized policies
  - Row filters and column masks

## What the Platform Does Not Guarantee

- Power BI report filters do not automatically become Databricks-enforced row security.
- A custom visual cannot be treated as the trusted source of identity or authorization.
- Direct browser-to-Databricks calls are not the most secure or portable enterprise pattern.
- Native Databricks Agent mode UX cannot currently be reproduced exactly via API because the API is not available for it.
- A custom visual should not be assumed to be able to create or re-author native Power BI visuals dynamically at runtime.

## Architecture Options

## Option 1: Enhanced Organizational Visual + Azure Proxy

Summary:

- Keep the assistant inside Power BI as an organizational visual
- Add a production-grade Azure-hosted proxy/orchestrator
- Move all secrets and routing logic out of the visual

Benefits:

- Fastest path from current prototype
- Familiar Power BI authoring model
- Easier internal rollout through organizational visuals
- Lower immediate UX change for report authors

Risks:

- Security and identity still revolve around a custom visual host
- In-visual authentication flexibility is weaker than in a full embedded app
- Cross-report and app-level experiences are harder to orchestrate cleanly
- Long-term UX parity with Genie-like workflows is limited

Use when:

- You need an internal enterprise pilot quickly
- Power BI report canvas must remain the only UI shell for now
- Security teams allow internal organizational visuals

## Option 2: Azure-Hosted Embedded App + Power BI Embedded + Azure Databricks Orchestrator

Summary:

- Build an Azure-hosted web application
- Embed Power BI reports in that app
- Run the assistant beside or over the report canvas
- Use Azure-hosted proxy/orchestrator for all assistant traffic

Benefits:

- Best security posture
- Best control over identity, policy, and telemetry
- Best support for interactive report changes using Power BI JS APIs
- Best long-term fit for multi-space routing, supervisor agents, and document+data fusion
- Best fit for future approvals, audits, session logging, and governed actions

Risks:

- Higher up-front solutioning effort
- More moving parts than a visual-only deployment
- Requires clear ownership across app, Power BI, and Databricks teams

Use when:

- Security and portability matter more than shortest delivery
- The assistant must drive bookmarks, filters, user-state, and app-level workflows
- You want a durable enterprise product, not just a report add-on

## Option 3: Direct-from-Visual Databricks Calls

Summary:

- Let the visual call Databricks directly using host URL and token settings

Status:

- Acceptable only for local development or constrained proof-of-concept work
- Not recommended as the target enterprise design

Why not:

- Secrets exposure risk
- Weak portability across environments
- Harder network and policy management
- Harder audit and enforcement

## Recommended Direction

Recommended target state:

- Option 2 as the long-term architecture
- Option 1 as a transitional phase if needed
- Option 3 only for dev and short-lived prototype use

## Security Reference Model

Security must be layered, not assumed.

### Layer 1: Microsoft Entra Identity

Use Microsoft Entra ID as the user identity anchor for:

- Application sign-in
- Power BI access
- Group-based entitlement decisions
- Audit and trace attribution

### Layer 2: Power BI Security

Use Power BI for:

- RLS on semantic models
- OLS for sensitive columns and hidden metadata
- Workspace and app access
- Premium/Fabric capacity-hosted report delivery

Important note:

- Power BI RLS/OLS protects the Power BI semantic model and report experience.
- It does not, by itself, secure the Databricks queries issued by Genie or another assistant backend.

### Layer 3: Azure Databricks Security

Use Azure Databricks for:

- Unity Catalog privileges and ownership
- Workspace-level bindings
- ABAC with governed tags
- Row filters
- Column masks
- Genie space permissions
- SQL warehouse permissions

Important note:

- This is where data-plane enforcement must live for Databricks-driven answers.

### Layer 4: Application / Proxy Policy

Use the Azure-hosted proxy or orchestrator for:

- User-to-domain routing
- Persona and policy mapping
- Request validation
- Allowed space / tool / action enforcement
- Observability
- Redaction and feedback capture

## Recommended Identity and Auth Patterns

### Power BI

Preferred internal pattern:

- Embed for your organization when the audience is internal Microsoft Entra users and the application is an internal enterprise app

Alternative pattern:

- App owns data with effective identity if you need stricter application-mediated control and user abstraction

Important considerations:

- If using service principal embedding with RLS, effective identity handling must be designed carefully
- Do not assume omission of effective identity is safe for protected datasets

### Azure Databricks

Recommended order of preference:

1. OAuth
2. Automatic auth passthrough where applicable
3. On-behalf-of-user authentication for per-user Databricks access
4. PAT only for development or temporary fallback

Production guidance:

- No production PATs stored in report settings
- No user-entered long-lived Databricks secrets in the visual

## RLS, OLS, RBAC, and ABAC Alignment

The design should explicitly separate these concerns.

### RLS

Use for:

- Power BI semantic model row restriction
- Report viewer segmentation
- Embedded report isolation using effective identity when needed

### OLS

Use for:

- Hiding sensitive columns and tables
- Preventing unauthorized metadata discovery in Power BI

### RBAC

Use for:

- Workspace access
- Catalog, schema, table, warehouse, Genie, and endpoint permissions
- Role-based operational entitlements

### ABAC

Use for:

- Scalable policy assignment using governed tags
- Cross-domain and multi-region policy standardization
- Sensitive-data treatment that changes by classification, geography, or business attribute

### Practical Rule

Treat Power BI security and Databricks security as complementary, not interchangeable.

A secure solution should assume:

- Power BI secures the report experience
- Databricks secures the data access path used by the assistant
- The proxy/orchestrator secures workflow and domain routing

## Semantic Foundation Strategy

This is the most important part of the whole design.

Your "A. Accuracy & Governance" and "B. Business Alignment & Semantic Layer" priorities should be addressed here first.

Recommended semantic stack:

1. Curated Azure Databricks source tables in Unity Catalog
2. Governed views or metric views for KPI logic
3. Genie spaces mapped to business domains
4. Power BI semantic models and reports aligned to the same governed logic

What should live here:

- KPI definitions
- Grain rules
- Weighted aggregations
- AOP target grain rules
- Synonyms and business labels
- Global naming conventions
- Multilingual aliases where needed
- Approved joins and time logic
- "Impacts_FR = SI" style domain rules

What should not live only in prompts:

- Core KPI formulas
- Grain corrections
- Security filters
- Join rules
- Column meaning disambiguation

## Metric Views Recommendation

For Azure-only solutioning, Azure Databricks metric views are strategically important.

Why they matter:

- They help enforce aggregation-first logic
- They reduce misuse of raw measure columns
- They support Power BI through BI compatibility mode
- They align strongly with your KPI governance requirements

Current caution:

- Power BI metric view BI compatibility mode is still Beta
- It requires:
  - Databricks Runtime 18.0+ SQL warehouse
  - ADBC driver
  - Recent Power BI Desktop or service connection behavior

Recommendation:

- Use metric views as the preferred future-state semantic pattern
- Keep a fallback design based on curated SQL views if Beta constraints block rollout

## Assistant and Interactivity Design

The assistant should be both conversational and operationally useful.

### What it should do

- Answer natural-language questions grounded in current report context
- Apply approved report filters and drill actions
- Trigger bookmark-based state changes
- Render its own result visualizations when needed
- Route multi-domain questions to the correct backend domain
- Provide structured outputs, not only prose

### What it should not do

- Let users bypass governed KPI logic
- Let users reach spaces or domains they are not authorized to access
- Present unverifiable calculations as fact
- Pretend report-layer filters are the same thing as data-layer security

### Recommendation on visual changes

Interpret "change visuals" in two tiers:

Tier 1:

- The assistant changes its own output format
- Table
- KPI cards
- Trend chart
- Bar chart
- Driver ranking
- Narrative summary

Tier 2:

- The assistant changes the surrounding report state
- Apply filters
- Change bookmark
- Navigate drill path
- Swap to pre-authored report pages or pre-authored views

Recommendation:

- Use Tier 1 inside the assistant UI
- Use Tier 2 via Power BI embedded APIs or supported report interactions
- Do not rely on unsupported runtime generation of native report visuals from inside a custom visual

## Multi-Space and Agent Strategy

Your multi-space requirement is feasible.

### Short-term

- Curate multiple Genie spaces by business domain
- Example domains:
  - Sales
  - Supply chain
  - OTIF / Fill Rate
  - Returns
  - Planning / AOP

### Mid-term

- Add Supervisor Agent or a custom orchestrator
- Route questions to the right space based on domain descriptions, user access, and report context

### Long-term

- Add document retrieval, policy retrieval, and domain functions
- Move from "Q&A assistant" to "decision co-pilot"

Important constraint:

- Genie Agent mode UX is not API-available today
- Supervisor Agent can provide orchestration, but it is not the same thing as embedding native Genie Agent mode inside Power BI

## Preferred Reference Architecture

```text
User
  |
  v
Microsoft Entra ID
  |
  v
Azure-hosted shell app or secure enterprise host
  |
  +--> Power BI embedded report
  |      |
  |      +--> RLS / OLS / bookmarks / filters / Premium capacity
  |
  +--> Assistant panel
         |
         v
Azure API Management or secure ingress
         |
         v
Azure-hosted proxy / orchestrator
         |
         +--> Policy engine
         +--> Telemetry / audit / feedback
         +--> Domain routing
         |
         v
Azure Databricks
         |
         +--> Genie spaces
         +--> Supervisor Agent or custom agent app
         +--> UC functions
         +--> SQL warehouse
         +--> Unity Catalog tables / views / metric views
         +--> ABAC / row filters / column masks / RBAC
```

## Recommended Phases

### Phase 0: Architecture and Governance Definition

- Finalize KPI contract inventory
- Define domain boundaries
- Define policy matrix
- Define identity and access model
- Decide on embedded app versus organizational visual transition path

### Phase 1: Secure Semantic Foundation

- Build governed metric layer in Azure Databricks
- Align Power BI and Genie to the same definitions
- Introduce row filters, column masks, and ABAC where needed
- Create domain-specific Genie spaces

### Phase 2: Production-Grade Integration Layer

- Replace dev proxy with Azure-hosted secure proxy/orchestrator
- Move secrets to managed identity, Key Vault, or OAuth-backed configuration
- Add audit logs, request logs, and policy enforcement

### Phase 3: Interactive User Experience

- Add supported report interactions
- Assistant-driven filters
- Bookmark application
- Drill-path actions
- Assistant-owned output visualizations

### Phase 4: Multi-Space Intelligence

- Add Supervisor Agent or custom orchestrator
- Route across multiple Genie spaces
- Add domain-aware fallback behavior
- Add confidence and explainability patterns

### Phase 5: Decision Intelligence

- Root cause analysis
- Driver ranking
- Recommendation templates
- Data + policy + document fusion
- Guided decision workflows

## Decision Register

### Decision 1: Should production depend on direct browser-to-Databricks calls?

Recommendation:

- No

Reason:

- Security and portability are weaker

### Decision 2: Should we treat PATs as acceptable production auth?

Recommendation:

- No

Reason:

- OAuth and OBO are stronger and explicitly recommended by Azure Databricks over PATs

### Decision 3: Should we centralize KPI logic in prompts?

Recommendation:

- No

Reason:

- KPI logic belongs in semantic assets and governed data contracts

### Decision 4: Should we rely on a custom visual as the final enterprise UX shell?

Recommendation:

- No, not as the final target

Reason:

- An embedded app provides better control for identity, interactivity, and future extensibility

### Decision 5: Should we use metric views?

Recommendation:

- Yes, as the preferred future-state pattern
- Maintain a fallback if Beta readiness is not acceptable for rollout timing

## Open Questions for Whiteboarding

- Who is the primary audience for the first production release?
- Internal users only, or external users too?
- Is an Azure-hosted shell application acceptable in the first release?
- Can we adopt Power BI embedded for the experience, or must the solution stay only inside report canvas initially?
- Which KPI domains must be in MVP?
- Which access dimensions matter most?
- Region
- Country
- Business unit
- Function
- Persona
- Market
- How much of ABAC can be adopted in the near term, given preview status?
- Are Azure Databricks metric views acceptable while still Beta?
- Do we need document-aware answers in MVP, or only structured data?
- Do we need multilingual prompting or only multilingual metadata?

## Recommended Next Architecture Artifacts

Before any code expansion, produce these five assets:

1. KPI governance matrix
2. Access-control matrix
3. Domain-to-space map
4. Interaction contract for assistant actions
5. Non-functional requirements sheet

### 1. KPI Governance Matrix

For each KPI, define:

- Business name
- Technical name
- Grain
- Formula owner
- Approved dimensions
- Allowed aggregations
- Disallowed uses
- Power BI source
- Genie source

### 2. Access-Control Matrix

For each role or persona, define:

- Power BI workspace access
- Power BI RLS role
- Power BI OLS visibility
- Databricks catalog/schema/table access
- Genie space access
- Allowed assistant actions

### 3. Domain-to-Space Map

Define:

- Domain name
- Genie space
- Semantic assets
- Trusted SQL functions
- Example queries
- Business glossary

### 4. Interaction Contract

Define exactly what the assistant may do:

- Read report context
- Apply filters
- Apply bookmarks
- Suggest views
- Render assistant-owned charts
- Export assistant results
- Show SQL only for approved roles

### 5. Non-Functional Requirements

Define:

- Security requirements
- Audit requirements
- Performance SLOs
- Latency targets
- Capacity expectations
- Trace and feedback retention
- Break-glass procedures

## Official References

Microsoft / Power BI:

- Power BI custom visual certification and restrictions:
  https://learn.microsoft.com/en-us/power-bi/developer/visuals/power-bi-custom-visuals-certified
- Power BI visual filters API:
  https://learn.microsoft.com/en-us/power-bi/developer/visuals/filter-api
- Power BI custom visual bookmarks:
  https://learn.microsoft.com/en-us/power-bi/developer/visuals/bookmarks-support
- Power BI custom visual Authentication API:
  https://learn.microsoft.com/en-us/power-bi/developer/visuals/authentication-api
- Generate embed token:
  https://learn.microsoft.com/en-us/power-bi/developer/embedded/generate-embed-token
- Embed for your organization sample:
  https://learn.microsoft.com/en-us/power-bi/developer/embedded/embed-sample-for-your-organization
- Embed a Power BI report in an application for your organization:
  https://learn.microsoft.com/en-us/power-bi/developer/embedded/embed-organization-app
- Power BI embedded analytics overview:
  https://learn.microsoft.com/en-us/power-bi/developer/embedded/embedded-analytics-power-bi
- Power BI embedded report filters:
  https://learn.microsoft.com/en-us/javascript/api/overview/powerbi/control-report-filters
- Power BI embedded report settings:
  https://learn.microsoft.com/en-us/javascript/api/overview/powerbi/configure-report-settings
- Power BI embedded report bookmarks:
  https://learn.microsoft.com/en-us/javascript/api/overview/powerbi/report-bookmarks
- Power BI personal bookmarks in embedded analytics:
  https://learn.microsoft.com/en-us/javascript/api/overview/powerbi/personal-bookmarks
- Power BI organizational visuals:
  https://learn.microsoft.com/en-us/power-bi/admin/organizational-visuals
- Power BI visuals tenant settings:
  https://learn.microsoft.com/en-us/fabric/admin/service-admin-portal-power-bi-visuals
- Power BI row-level security:
  https://learn.microsoft.com/en-us/power-bi/enterprise/service-admin-rls
- Power BI row-level security guidance:
  https://learn.microsoft.com/en-us/power-bi/guidance/rls-guidance
- Power BI object-level security:
  https://learn.microsoft.com/en-us/fabric/security/service-admin-object-level-security
- Power BI security white paper:
  https://learn.microsoft.com/en-us/power-bi/guidance/whitepaper-powerbi-security
- Report consumer security planning:
  https://learn.microsoft.com/en-us/power-bi/guidance/powerbi-implementation-planning-security-report-consumer-planning
- Fabric security overview:
  https://learn.microsoft.com/en-us/fabric/security/security-overview

Azure Databricks:

- Query metric views in Power BI:
  https://learn.microsoft.com/en-us/azure/databricks/partners/bi/power-bi-metric-views
- Set up and manage a Genie space:
  https://learn.microsoft.com/en-us/azure/databricks/genie/set-up
- Agent mode in Genie spaces:
  https://learn.microsoft.com/en-us/azure/databricks/genie/agent-mode
- Supervisor Agent:
  https://learn.microsoft.com/en-us/azure/databricks/generative-ai/agent-bricks/multi-agent-supervisor
- Authentication for AI agents:
  https://learn.microsoft.com/en-us/azure/databricks/generative-ai/agent-framework/authenticate-on-behalf-of-user
- Access control in Unity Catalog:
  https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/access-control
- Unity Catalog ABAC:
  https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/abac/
- Row filters and column masks:
  https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/filters-and-masks/
- Configure authorization in a Databricks app:
  https://learn.microsoft.com/en-us/azure/databricks/dev-tools/databricks-apps/auth
- Configure permissions for a Databricks app:
  https://learn.microsoft.com/en-us/azure/databricks/dev-tools/databricks-apps/permissions
- Authorize access to Azure Databricks resources:
  https://learn.microsoft.com/en-us/azure/databricks/dev-tools/auth/
- OAuth for user access:
  https://learn.microsoft.com/en-us/azure/databricks/dev-tools/auth/oauth-u2m
- OAuth for service principals:
  https://learn.microsoft.com/en-us/azure/databricks/dev-tools/auth/oauth-m2m
- OAuth token federation:
  https://learn.microsoft.com/en-us/azure/databricks/dev-tools/auth/oauth-federation
- PAT authentication guidance:
  https://learn.microsoft.com/en-us/azure/databricks/dev-tools/auth/pat

## Final Recommendation

Do not jump from the current prototype straight into implementation scaling.

First, align on:

- Security model
- Semantic governance model
- Interaction model
- Delivery shell
- Identity model
- Multi-space routing model

Then build against the architecture, not against the current prototype's limitations.

If a single sentence summary is needed:

Build an Azure-only, Entra-secured, Azure-hosted assistant experience that embeds Power BI, routes through a governed Azure proxy/orchestrator, and uses Azure Databricks as the semantic and agent backbone.
