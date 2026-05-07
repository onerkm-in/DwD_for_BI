# Disclaimer

> **Last updated:** 2026-05-07

## What PepPulse Does

PepPulse is a Power BI custom visual that uses AI to summarize and explore the
data already bound to your report. It generates narrative briefings, answers
follow-up questions in plain language, and surfaces trends, drivers, and
risks alongside the numbers your audience already trusts.

This document describes how to use PepPulse responsibly, what to verify, and
where the legal lines sit. Read this once before deploying PepPulse to a
viewer audience or a regulated workflow — then come back to it when you add
new domains, new spaces, or new backends.

## How to use AI output well

PepPulse uses Databricks Genie (and optionally Azure OpenAI, AWS Bedrock,
or Databricks AI Gateway) under the hood. AI-generated answers, SQL queries,
and summaries are a starting point for discussion — not a final answer.

- **Verify numbers** in critical workflows against your source of truth before
  you act on them.
- **Treat insights as a hypothesis** to investigate further, not a closing
  argument.
- **Pair PepPulse with deterministic SQL** for governed scenarios. Section H
  + Custom SQL Mode lets numbers come from your warehouse while AI handles
  the narrative around them — that's the recommended pattern for finance
  close, regulatory reporting, and any high-stakes decision surface.
- **Review generated SQL** before promoting any auto-generated query into a
  production pipeline.

## Open-source community project

This software (the "Databricks Genie AI Assistant for Power BI", marketed as
**PepPulse**) is an **open-source community project** released under the
[MIT License](./LICENSE). It is **not** an official product of Microsoft
Corporation or Databricks, Inc.

## Data Flow

When you use PepPulse:

1. Power BI report context (field names, filtered values, measure totals) can
   be sent to your chosen AI backend via REST — either directly or through an
   optional proxy. This can be disabled in the visual with
   `Privacy - Send Report Context To Genie`.
2. A Databricks Personal Access Token (PAT) may be transmitted in the
   `Authorization` header of API requests, unless a proxy injects
   authentication server-side.
3. Feedback (thumbs up/down, comments) is stored locally when using the
   proxy, or discarded in direct mode.

**You are responsible for ensuring that the data flowing through PepPulse
complies with your organization's data governance, privacy, and security
policies.**

## Regulated Industries

If you operate in a regulated industry (finance, healthcare, government,
energy, insurance, etc.):

- PepPulse has **not** been certified, audited, or validated for regulatory
  compliance. The community project does not ship a formal compliance
  attestation.
- Do not use AI-generated outputs as the sole basis for decisions that
  require regulatory sign-off, audit traceability, or attestation.
- Pair the AI narrative with deterministic SQL (Section H + Custom SQL
  Mode) so that the load-bearing numbers come from your governed warehouse
  rather than from the model.
- Consult your compliance team before deploying PepPulse in production
  environments. Treat the visual as you would any other analytics tool that
  consumes warehouse data on behalf of an end user.

## No Warranty

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND. See the
[LICENSE](./LICENSE) for full terms.

## Trademarks

- **Power BI** and **Microsoft Fabric** are trademarks of Microsoft
  Corporation.
- **Databricks** and **Genie** are trademarks of Databricks, Inc.

PepPulse is not affiliated with, endorsed by, or sponsored by Microsoft
Corporation or Databricks, Inc. Use of their names is solely for descriptive
purposes to indicate platform compatibility.

## AI Assistance Disclosure

Portions of PepPulse were developed with the assistance of AI coding tools
(GitHub Copilot, Claude). All AI-generated code was reviewed, tested, and
integrated by the project maintainer(s).

---

> **TL;DR for report authors.** PepPulse summarizes and explores your bound
> data. Verify numbers in critical workflows. Treat insights as a starting
> point for discussion, not a final answer. For governed scenarios, pair
> with deterministic SQL sections so numbers come from your warehouse and
> AI handles the narrative around them.
