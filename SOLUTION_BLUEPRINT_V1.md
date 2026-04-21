# Solution Blueprint v1

Last updated: 2026-04-21
Companion to: `docs/archive/MICROSOFT_FIRST_WHITEBOARD_REFERENCE.md` (archived historical reference)
Status: Architecture reference — MVP visual and proxy are working, targeting demo polish

## Implementation Status

The following components from this blueprint have been implemented:

| Component | Status | Notes |
|---|---|---|
| Power BI custom visual | ✅ Working | React 19 + TypeScript, 82 KB packaged |
| Databricks Genie integration | ✅ Working | Start conversation, poll, parse response |
| Local proxy / orchestrator | ✅ Working | `proxy/server.js` on 127.0.0.1:8787 |
| Query result enrichment | ✅ Working | Proxy fetches and inlines table data |
| Named profile routing | ✅ Working | `config.json` supports multiple profiles |
| Feedback capture | ✅ Working | Proxy-side JSONL logging |
| Dark theme | ✅ Working | Full visual coverage |
| Mandatory scope filter injection | ✅ Working | `buildMandatoryScope()` emits `## ACTIVE FILTERS (MANDATORY SCOPE)` block prepended to every prompt |
| Progressive 6-stage AI Insights | ✅ Working | `buildInsightsStagePrompts()` → HEADLINE / KPI / TRENDS / DRIVERS / RISKS / ACTIONS, sequential in `runInsights` |
| Security posture (opt-in) | ✅ Working | Format pane: scope-only (default) / RLS-aware / OLS-aware / RLS+OLS; badge `🛡` adapts |
| UC row-filter & column-mask guidance | ✅ Working | Author-configurable hints emitted into scope block when enabled |
| Auth mode toggle | ✅ Working | PAT (default) / OBO guidance surfaced via `capabilities.json → objects.security` |
| Microsoft Entra ID auth | 🔜 Planned | `@azure/identity` scaffolded, OBO wiring not yet live |
| Azure-hosted proxy | 🔜 Planned | Currently localhost only |
| Multi-space routing | 🔜 Planned | Infrastructure exists via profiles |
| Supervisor Agent | 📋 Future | Architecture defined, not implemented |
| Power BI certified visual | 📋 Future | Pending marketplace submission |
| Token rotation (Managed Identity / SP OAuth) | 📋 Future | Azure Managed Identity or Service Principal OAuth as default auth; PAT remains fallback. Planned post-MVP once OBO wiring is live. |
| Anonymous usage telemetry | 📋 Future | Counter-only metrics (questions asked, response times, roles used) — no PII. Architecture TBD; opt-in by default. |
| Localisation (i18n) | 📋 Future | All UI strings currently hardcoded English. Planned for multi-market expansion; no framework selected. |

## Purpose

This document translates the broader whiteboard reference into a more executable solution blueprint.

Current scope lock:

- Azure-only solution
- Azure Databricks only
- Azure-hosted application and control plane only
- Power BI / Fabric remains in scope as the analytics and report layer
- AWS and GCP patterns are out of scope

Use this file when we need to discuss:

- The target architecture
- Security and identity flow
- Component responsibilities
- Delivery options
- Phase-by-phase scope
- How the design maps to your business priorities

This is still not a coding specification. It is the architecture bridge between research and implementation.

## One-Line Target

Build an Azure-only, Entra-secured analytics copilot that embeds or integrates with Power BI, uses Azure Databricks as the governed semantic and agent backbone, and enforces policy through an Azure-hosted proxy or orchestrator.

## Vision

The product should feel like:

- A Databricks-grade conversational analytics assistant
- A Power BI-native interactive experience
- A governed enterprise decision layer

It should not be:

- A prompt wrapper around raw tables
- A direct-browser integration that stores secrets in the report
- A loose BI chatbot that ignores semantic contracts

## Out of Scope

For this blueprint version, exclude:

- AWS Databricks deployment paths
- GCP Databricks deployment paths
- Multi-cloud orchestrator design
- Non-Azure hosting targets
- Cloud-agnostic abstraction work that delays the Azure-first foundation

## Design Goals

### Primary goals

- Maximize security
- Maximize usability
- Maximize portability across environments
- Maximize answer quality and KPI correctness
- Minimize duplicated business logic

### Operating goals

- Respect Power BI RLS and OLS
- Respect Databricks RBAC and ABAC
- Preserve a single source of truth for business logic
- Support domain-based scale across multiple Genie spaces
- Enable interactive report workflows
- Create a foundation for decision intelligence, not only Q&A

## Target Solution Shape

Recommended long-term target:

```text
Microsoft Entra ID
    |
    v
Azure-hosted enterprise shell app
    |
    +----------------------+
    |                      |
    v                      v
Power BI embedded      Assistant experience
report canvas          (chat + actions + guided analytics)
    |                      |
    |                      v
    |               Azure API ingress
    |                      |
    |                      v
    |               Secure proxy / orchestrator
    |                      |
    |        +-------------+-------------+
    |        |             |             |
    |        v             v             v
    |   Policy engine  Telemetry    Routing layer
    |                      |
    +----------------------+----------------------+
                           |
                           v
                    Azure Databricks
                           |
        +------------------+------------------+
        |                  |                  |
        v                  v                  v
   Genie spaces      Supervisor Agent    UC functions / SQL
        |                  |                  |
        +------------------+------------------+
                           |
                           v
                    Unity Catalog assets
                    metric views / governed views
```

## Recommended Delivery Model

Only Azure-hosted delivery models are considered valid target architectures in this blueprint.

## Preferred model: Embedded enterprise application

This is the strongest design for your goals.

Why:

- Identity is easier to control
- Security policies are easier to enforce
- Report interactions are richer
- Bookmarks and report-state changes are easier to manage
- Azure services can own routing, audit, logging, and approvals

Recommended Azure stack:

- `Azure App Service` or `Azure Container Apps`
- `Microsoft Entra ID`
- `Power BI Embedded / Fabric capacity`
- `Azure API Management` optionally in front of the assistant API
- `Azure Key Vault`
- `Azure Application Insights`
- `Azure Databricks`

## Transitional model: Organizational Power BI visual

This remains useful for:

- Internal pilot rollout
- Rapid testing with report authors
- Proving UX direction before full embedded app investment

This should not be treated as the final security boundary.

## Component Responsibilities

## 1. Microsoft Entra ID

Responsibilities:

- User authentication
- Group membership
- Application access control
- Audit identity anchor

Should decide:

- Who the user is
- What high-level organizational identity they belong to

Should not decide alone:

- Which rows in Databricks they may query
- Which Genie spaces they may access
- Which KPI formulas exist

## 2. Power BI / Fabric

Responsibilities:

- Report canvas
- Premium/Fabric capacity execution
- Viewer experience
- RLS and OLS for Power BI semantic model
- Bookmarks, persistent filters, and report navigation

Best use:

- Highly interactive analytics UI
- Drill paths and curated business views
- Executive-friendly presentation layer

Important limitation:

- Power BI security alone does not secure Databricks assistant queries

## 3. Azure-hosted proxy or orchestrator

Responsibilities:

- Secure ingress for assistant traffic
- Token and credential handling
- Session management
- Policy enforcement
- Domain routing
- Audit logging
- Feedback capture
- Confidence and trace controls

This is the control plane of the solution.

## 4. Azure Databricks

Responsibilities:

- Semantic source of truth
- Governed KPI definitions
- Genie spaces
- Agent orchestration and tools
- Unity Catalog access control
- Row filters and column masks
- ABAC and RBAC enforcement

This is the data intelligence backbone of the solution.

## 5. Genie spaces

Responsibilities:

- Domain-specific conversational analytics
- Natural language to SQL over governed data
- Knowledge-store context
- Example SQL and business guidance

Best use:

- Focused domain chat
- Structured analysis
- Natural-language exploration tied to approved datasets

## 6. Supervisor Agent or custom orchestrator

Responsibilities:

- Route across multiple Genie spaces
- Mix structured and unstructured reasoning
- Call functions and tools
- Support more advanced decision workflows

Best use:

- Multi-domain questions
- Decision intelligence
- Composite flows such as "find issue, explain it, suggest action"

## Security Blueprint

Security should be designed as a layered control system.

## Security Layer 1: Identity

Use:

- Microsoft Entra ID for application sign-in
- Clear mapping between user, group, persona, and region/domain

Controls:

- App access
- Power BI app/report access
- Base organizational entitlement

## Security Layer 2: Power BI

Use:

- RLS for report-level segmentation
- OLS for hiding sensitive columns/tables
- Workspace/app membership and permissions

Controls:

- What the user sees in the report
- Which report states they can interact with

Important rule:

- Do not assume Power BI RLS is enough for Databricks assistant traffic

## Security Layer 3: Databricks

Use:

- Unity Catalog privileges
- Workspace bindings
- ABAC using governed tags
- Row filters
- Column masks
- Genie space ACLs
- Warehouse access

Controls:

- What the assistant can query
- Which domains the user can reach
- Which fields are masked or redacted

## Security Layer 4: Proxy / Orchestrator

Use:

- Route validation
- Tool allowlists
- Domain and persona enforcement
- Query pattern restrictions
- Output redaction
- Telemetry and evidence

Controls:

- Which spaces can be queried
- Which tools can be invoked
- Which actions can be triggered
- Whether raw SQL is shown
- Whether data export is allowed

## Security Layer 5: Semantic design

Use:

- Metric views or governed views
- Approved grain logic
- Canonical KPI definitions
- Synonym libraries
- Reusable business vocabulary

Controls:

- Whether responses are mathematically and semantically trustworthy

## Identity and Authorization Flows

## Flow A: Recommended internal enterprise flow

```text
User signs in with Entra ID
    ->
Shell app identifies user and roles
    ->
Power BI report is embedded with proper access model
    ->
Assistant request goes to Azure proxy
    ->
Proxy maps user -> persona -> domain permissions
    ->
Proxy calls Azure Databricks using OAuth / OBO / managed auth pattern
    ->
Databricks enforces UC permissions, filters, masks, and Genie access
    ->
Response returns with policy-aware formatting
```

## Flow B: Transitional visual-based flow

```text
User opens report
    ->
Organizational visual loads
    ->
Visual sends assistant request to secure Azure proxy
    ->
Proxy determines user context from signed-in environment and app-side policy
    ->
Proxy routes to Azure Databricks
    ->
Response returns to visual
```

Important note:

- In the transitional model, the proxy still needs to own policy and auth decisions.
- The visual should not be the primary trust anchor.

## Semantic Blueprint

This area directly supports your highest-value priorities.

## Semantic target state

```text
Raw / operational tables
    ->
Conformed business views
    ->
Governed KPI layer
    ->
Metric views or aggregate-safe semantic views
    ->
Genie spaces + Power BI semantic model alignment
```

## Semantic rules

- KPI formulas are authored once
- Grain is explicit
- Weighted aggregations are enforced in the semantic layer
- Time logic is canonical
- Synonyms and multilingual labels are curated
- Unsafe raw columns are not exposed directly where avoidable

## Why this matters for your priorities

This is where we solve:

- Wrong aggregation risk
- Weighted average errors
- AOP misuse at wrong grain
- Naming inconsistency
- SQL drift across teams
- Misinterpretation by both users and AI

## Power BI Interactivity Blueprint

## Interaction modes to support

### Mode 1: Read report context

The assistant should:

- Read current filters
- Read current selection context
- Read visible dimensions/measures bound to it

### Mode 2: Drive supported report actions

The assistant should be able to:

- Apply approved filters
- Trigger drill-oriented views
- Apply bookmarks
- Navigate to curated report states

### Mode 3: Render assistant-owned visuals

The assistant should render its own:

- KPI cards
- Tables
- Trend charts
- Contribution charts
- Driver ranking charts
- Narrative summaries

### Mode 4: Guided analytics

The assistant should guide the user through:

- Root cause flow
- Variance breakdown flow
- Trend investigation flow
- Decision playbooks

## Practical recommendation on "changing visuals"

Use two controlled approaches:

1. Change the assistant's own output visualizations dynamically
2. Change the Power BI report state through supported interactions such as filters and bookmarks

Avoid assuming:

- Runtime creation or arbitrary mutation of native Power BI visuals from inside the assistant

## Multi-Space Blueprint

## Domain model

Recommended domain split:

- Commercial / Sales
- Supply chain
- OTIF / Fill Rate / Service
- Returns / quality
- Finance / AOP / target management
- Policy / SOP / documentation in future phases

Each domain should have:

- A Genie space
- Domain glossary
- Example SQL
- Curated semantic assets
- Trusted rules and joins

## Routing model

### Stage 1

- Explicit space selection
- One report or one assistant page points to one domain

### Stage 2

- Domain hints and chips
- Automatic routing based on question type and current report context

### Stage 3

- Supervisor Agent or custom orchestrator routes across multiple domains
- User sees one unified assistant

## Recommendation

Do not expose raw `spaceId` thinking to end users in the final design.

Prefer:

- Unified assistant
- Hidden routing
- Optional domain pinning for expert users

## Mapping to Your Priority Model

## A. Accuracy and Governance

Primary solution controls:

- Governed KPI layer
- Metric views / governed views
- Databricks semantic contracts
- Trusted SQL examples
- Proxy policy restrictions

Priority level:

- Highest

Phase ownership:

- Phase 0 and Phase 1

## B. Business Alignment and Semantic Layer

Primary solution controls:

- Business glossary
- Synonyms
- Multilingual business labels
- Domain instructions
- Reusable KPI library

Priority level:

- Highest

Phase ownership:

- Phase 0 and Phase 1

## C. Performance and Query Optimization

Primary solution controls:

- Pre-modeled semantic layer
- Reduced join complexity
- Metric views
- Cache-friendly patterns
- Domain routing

Priority level:

- High

Phase ownership:

- Phase 1 and Phase 2

## D. Genie for Power BI — Accuracy

Primary solution controls:

- Curated Genie spaces
- Example SQL
- Trusted assets
- Domain-specific instructions
- Controlled routing

Priority level:

- High

Phase ownership:

- Phase 1 and Phase 2

## E. Advanced Analytics Enablement

Primary solution controls:

- Semantic inputs with correct ratios and grain
- Reusable analytical functions
- Structured outputs

Priority level:

- Medium-high

Phase ownership:

- Phase 3 and Phase 4

## F. Decision Intelligence

Primary solution controls:

- Multi-step orchestration
- Driver analysis templates
- Decision workflows
- Recommended action patterns

Priority level:

- Strategic

Phase ownership:

- Phase 4 and Phase 5

## G. Reusability and Scalability

Primary solution controls:

- Domain modularity
- Shared policy layer
- Shared semantic contracts
- Shared identity model
- Centralized proxy/orchestrator

Priority level:

- High

Phase ownership:

- All phases

## Mapping to Your Chat Mode Requirements

## Strong fit in early phases

- Natural language querying
- Time filters and grouping
- KPI comparisons
- Variance analysis
- Trend analysis
- Explain metric meaning
- Summaries and narrative output
- Tabular results
- Follow-up context retention

## Fit after interactivity work

- Filter and drill actions
- Guided report navigation
- Output visual switching
- Comparison views
- Contextual report-state changes

## Fit after orchestration work

- Root cause analysis
- Driver ranking
- Multi-step chained analysis
- Composite questions across domains
- Data + document fusion
- Decision-ready recommendations

## Partial or caution areas

- Forecasting
- Sensitivity analysis
- Anomaly detection
- Correlation reasoning

These are feasible, but they should not rely on raw LLM behavior alone. They need:

- Governed data inputs
- Reusable functions or templates
- Explainable analytical logic

## Phase Plan

## Phase 0: Architecture Lock

Outputs:

- Security model
- Delivery model
- KPI contract inventory
- Access-control matrix
- Domain map

Exit criteria:

- Stakeholders agree on architecture before code expansion

## Phase 1: Semantic and Governance Foundation

Outputs:

- Governed views or metric views
- Business glossary
- Domain-specific Genie spaces
- Initial row filters and masks
- Policy matrix

Primary value:

- Solves A and B

## Phase 2: Secure Integration Layer

Outputs:

- Azure-hosted production proxy/orchestrator
- OAuth-first auth model
- Audit trail
- Feedback capture
- Policy-based routing

Primary value:

- Makes the solution enterprise-safe and portable

## Phase 3: Interactive Experience

Outputs:

- Assistant-driven filtering
- Bookmark workflows
- Drill-aware UX
- Assistant-owned charts and views
- Better executive and analyst modes

Primary value:

- Makes the solution usable and compelling

## Phase 4: Multi-Space Intelligence

Outputs:

- Supervisor Agent or custom orchestrator
- Multi-domain routing
- Confidence and trace model
- Decision templates

Primary value:

- Expands from domain chat to enterprise copilot

## Phase 5: Decision Intelligence and Knowledge Fusion

Outputs:

- Data + document reasoning
- Policy-aware explanations
- Recommendations and action prioritization
- Guided decision flows

Primary value:

- Reaches your target zone

## MVP Recommendation

The MVP should not try to do everything.

Recommended MVP:

- One Azure-only secure integration path
- One or two core domains only
- Strong semantic governance
- Curated Genie spaces
- Secure Azure proxy
- Assistant-owned output views
- Power BI context awareness
- Limited, safe report interactions

MVP should prove:

- Correctness
- Security
- Usability
- Portability

It does not need to prove:

- Full decision intelligence
- Full multi-domain orchestration
- Full document fusion

## Architecture Decision Points

These are the decisions we should lock before coding.

1. Delivery shell
- `Embedded app` or `organizational visual first`

2. Databricks auth model
- `OBO`, `OAuth service principal`, or staged hybrid

3. Semantic contract approach
- `Metric views first` or `governed SQL views first`

4. Routing approach
- `Single-domain MVP`, `multi-space explicit`, or `supervisor from day one`

5. Report interaction approach
- `Read-only context`, `filter-driven`, or `bookmark-driven`

6. Export and diagnostics policy
- Who can see SQL, trace, downloads, and row detail

## Architecture Risks

## Risk 1: Overloading the visual with responsibilities

Mitigation:

- Keep security and routing server-side

## Risk 2: Treating report filters as data security

Mitigation:

- Enforce security again in Azure Databricks and proxy policy

## Risk 3: Weak semantic design

Mitigation:

- Make semantic contracts phase-one work, not phase-later work

## Risk 4: Trying to match native Genie Agent mode exactly

Mitigation:

- Build for governed excellence and interactivity, not pixel-perfect parity with unavailable APIs

## Risk 5: Doing too much in MVP

Mitigation:

- Start with correctness and control

## Whiteboarding Session Agenda

Recommended order for future workshops:

1. Confirm the delivery shell
2. Confirm the security model
3. Confirm the semantic foundation pattern
4. Confirm domain boundaries
5. Confirm interaction contract
6. Confirm MVP scope
7. Confirm phase roadmap

## Working Recommendation

If we had to choose today, the best architecture recommendation is:

- Long-term target: `Azure-hosted embedded app + Power BI embedded + Azure Databricks proxy/orchestrator`
- Transitional path: `organizational visual + secure Azure proxy`
- Semantic foundation: `governed views or metric views aligned across Power BI and Genie`
- Security posture: `Entra + Power BI RLS/OLS + Databricks RBAC/ABAC + row filters/masks + proxy policy`
- Intelligence roadmap: `single-domain trust first, multi-space orchestration second, decision intelligence third`

## Companion References

- [docs/archive/MICROSOFT_FIRST_WHITEBOARD_REFERENCE.md](docs/archive/MICROSOFT_FIRST_WHITEBOARD_REFERENCE.md) (archived)
- [HANDOVER.md](HANDOVER.md)

## Final Blueprint Statement

The right foundation is not "build a chatbot in Power BI."

The right foundation is:

Build a governed Azure-only decision layer where Power BI is the interactive business surface, Azure Databricks is the semantic and reasoning engine, and Azure-hosted services enforce identity, policy, routing, and trust.
