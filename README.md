# PepPulse — AI Analytics for Power BI

> **A Power BI custom visual that embeds AI-assisted analytics directly inside any report.** Bind data, get an auto-generated executive briefing on the **AI Insights** tab, or ask plain-English questions on the **Chat** tab. Backend-agnostic: works with Databricks Genie, Databricks AI Gateway (preview), Azure OpenAI, or AWS Bedrock through the same UI.

## Who is it for?

Report authors, BI analysts, and data leaders who want AI-driven narrative + chat on top of governed data, **without leaving Power BI** and **without per-seat AI licenses**. Drop the `.pbiviz` into any report; viewers get inline analytics next to the charts they already trust.

---

> [!NOTE]
> **Using PepPulse with AI** — PepPulse uses AI to summarize and explore your bound data. **Verify numbers in critical workflows** — treat insights as a starting point for discussion, not a final answer. For governed scenarios (finance close, regulatory reporting), pair with deterministic SQL sections (**Section H + Custom SQL Mode**) so numbers come from your warehouse and AI handles the narrative around them.
>
> Full disclaimer: [DISCLAIMER.md](./DISCLAIMER.md)

---

## Quick start (3 steps)

### 1. Build the visual

```powershell
# Node 18-22 required (Node 24+ crashes pbiviz)
.\build.ps1
```

This installs deps, lints, type-checks, and packages a `.pbiviz` into `genieChatVisual/dist/`.

### 2. Start the proxy (recommended)

```powershell
cd proxy
copy config.example.json config.json
# Edit config.json with your Databricks host + spaceId + PAT
node server.js
```

Proxy listens on `127.0.0.1:8787`. (Direct browser → Databricks mode also works for dev — see [`docs/AUTHOR_GUIDE.md`](docs/AUTHOR_GUIDE.md) Part 2 "Connection Modes".)

### 3. Import into Power BI Desktop and configure

1. Open your `.pbip` (or create a new one).
2. **…** → **Import a visual from a file** → pick the `.pbiviz` from `genieChatVisual/dist/`.
3. Add the visual to the canvas, bind at least one dimension and measure.
4. Click the **Connected** capsule → **Setup** → fill in **API Base URL** = `http://127.0.0.1:8787` (or, in Direct mode, paste your Databricks host + PAT + Genie space ID).
5. Ask a question.

Full configuration walkthrough lives in [`docs/AUTHOR_GUIDE.md`](docs/AUTHOR_GUIDE.md) Parts 1–2. The 90-field Setup tab is documented section by section.

---

## Where do I find X?

For everything else, **[`docs/INDEX.md`](docs/INDEX.md)** is the master navigator. Audience-routed table, doc-by-doc one-liner, common-question FAQ. Start there if you don't already know what you're looking for.

> **Picking up the codebase fresh — human, AI agent, or future self?** Read **[`docs/BEAST_MODE_MEMORY.md`](docs/BEAST_MODE_MEMORY.md)** first. 5-minute orientation covering project state, 14-cycle ship history, active tripwires, and the architectural decisions behind every major pattern. North-star continuity for whoever picks up next.

| Topic | Doc |
|---|---|
| North-star orientation (read first) | [`docs/BEAST_MODE_MEMORY.md`](docs/BEAST_MODE_MEMORY.md) |
| Master navigator | [`docs/INDEX.md`](docs/INDEX.md) |
| Author / operations guide (10-part combined doc) | [`docs/AUTHOR_GUIDE.md`](docs/AUTHOR_GUIDE.md) |
| Forum-facing executive narrative | [`docs/MASTER_GUIDE.md`](docs/MASTER_GUIDE.md) |
| System topology, cost ladder, security tiers | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) |
| Roadmap, wave specs, narrative & UX audits | [`docs/ROADMAP.md`](docs/ROADMAP.md) |
| Session-by-session shipment log (LIFO) | [`docs/HANDOVER.md`](docs/HANDOVER.md) |
| Release process & release notes | [`docs/RELEASE.md`](docs/RELEASE.md) |
| Feedback tracker, stale-code log, project memory | [`docs/CONTINUITY.md`](docs/CONTINUITY.md) |
| Standalone security audit | [`docs/SECURITY_REVIEW.md`](docs/SECURITY_REVIEW.md) |
| What we measure today (honest statement) | [`docs/QUALITY_METHODOLOGY.md`](docs/QUALITY_METHODOLOGY.md) |
| Analytics domain taxonomy (research-backed) | [`docs/ANALYTICS_DOMAIN_TAXONOMY.md`](docs/ANALYTICS_DOMAIN_TAXONOMY.md) |
| Insights section archetype taxonomy (research-backed) | [`docs/INSIGHTS_SECTION_TAXONOMY.md`](docs/INSIGHTS_SECTION_TAXONOMY.md) |
| Architecture Decision Records | [`docs/adr/`](docs/adr/) |
| Claude Code / LLM session guide | [`CLAUDE.md`](./CLAUDE.md) |

---

## Latest release

See [`docs/RELEASE.md`](docs/RELEASE.md) Part 2 (release notes — newest first). The forum-prep cut is tagged on GitHub at the latest release page.

---

## Architecture in one paragraph

The visual (React 19 + TypeScript) runs inside Power BI's custom-visual sandbox and uses **XHR-only** networking (the sandbox blocks `fetch`). It either calls Databricks Genie REST directly (Direct mode, dev only) or routes through a local Express **proxy** (`proxy/server.js`) that adds CORS bypass, profile routing, OAuth M2M / Service Principal auth, rate limiting, request-id correlation, and audit logging. The proxy is stateless and deploys to Azure App Service in ~15 minutes (see [`docs/AUTHOR_GUIDE.md`](docs/AUTHOR_GUIDE.md) Part 9). Full topology, cost ladder ($33/mo Azure infra to support 50 users), and security tiers (PAT → Service Principal → PBI Embedded SSO) live in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Tagline & legal

> **PepPulse** — AI analytics that lives where your reports already do.

- **License:** [LICENSE](./LICENSE) (MIT)
- **Disclaimer:** [DISCLAIMER.md](./DISCLAIMER.md) — AI accuracy, regulated industries, the "verify numbers" note
- **Third-party licenses:** [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md)
- **Security policy:** [SECURITY.md](./SECURITY.md)
- **Code of conduct:** [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)
- **Contributing:** [CONTRIBUTING.md](./CONTRIBUTING.md) — DCO sign-off required

### Trademarks

**Power BI** and **Microsoft Fabric** are trademarks of Microsoft Corporation. **Databricks** and **Genie** are trademarks of Databricks, Inc. This project is not affiliated with, endorsed by, or sponsored by Microsoft or Databricks.

### AI assistance disclosure

Portions of this project were developed with the assistance of AI coding tools (GitHub Copilot, Claude). All AI-generated code was reviewed, tested, and integrated by the project maintainer(s).
