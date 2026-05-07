# PepPulse — Release Process & Release Notes (Consolidated)

> **Pre-flight release gate (laptop = production) plus the cumulative customer-facing release log.**
>
> **Cross-references:** [`INDEX.md`](INDEX.md), [`HANDOVER.md`](HANDOVER.md), [`CONTINUITY.md`](CONTINUITY.md), [`AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md).


---

## Part 1 — Pre-Flight Release Checklist (laptop = production)

*Source: `docs/RELEASE_CHECKLIST.md` — original title: "Release checklist (laptop = production)".*

## Release checklist (laptop = production)

> The maintainer's laptop workspace **is** the production environment for
> this project — there is no shared CI/CD pipeline. This file documents the
> repeatable local release gate so the green-or-red answer is reproducible.

### One command

```powershell
pwsh -NoProfile -File .\scripts\release-check.ps1
```

Returns exit code `0` only when every step below passes. Stops at the first
failure and prints which step failed.

### Steps the gate runs (in order)

1. **Visual install** — `npm ci` in `genieChatVisual/` (skipped if `node_modules` already present).
2. **Visual ESLint** — `--max-warnings=0` on `src/**/*.{ts,tsx}`.
3. **Visual TypeScript** — `tsc --noEmit`.
4. **Visual vitest** — full suite (currently 741/741).
5. **Proxy install** — `npm ci` in `proxy/` (skipped if `node_modules` already present).
6. **Proxy jest** — full suite (currently 112/112).
7. **Credentials scan** — `scripts\Check-Credentials.ps1` looks for plaintext PATs / tokens.
8. **Package** — `.\build.ps1` (lint + tsc + `pbiviz package`).
9. **Smoke (live)** — `smoke-full.ps1` + `smoke-rls-ols.ps1` against the configured Databricks workspace.

### When you can skip steps

| Flag | Use when |
|---|---|
| `-SkipSmoke` | No live Databricks creds available (e.g. offline laptop, secrets rotated). Only safe for non-release passes. |
| `-SkipPackage` | Pure correctness pass — you only want to know whether tests/lint/type are green. |
| `-SkipCredentials` | Working in a workspace you've already scanned this session and the diff doesn't touch config. |

A release pass — i.e. a build you intend to deploy to a PBIP — should run with **no skip flags** and end on `Release-check PASSED`.

### After the gate passes

1. Deploy the freshly-built `.pbiviz` to the active PBIP sandbox (`PBI/DwD_PBI_Demo.Report/`) per the routine in [`CLAUDE.md`](../CLAUDE.md#canonical-run-sequence-must-pass-before-every-commit).
2. Spot-check the visual in Power BI Desktop on both pages (`pg_genie_single`, `pg_supervisor`). The Codex Review #2 C7 live-test matrix lives in `docs/FEEDBACK_BY_COPILOT.md` (untracked since Session 53; original Review #1 retrievable via `git show 10aff09:docs/FEEDBACK_BY_COPILOT.md`).
3. Update [`HANDOVER.md`](../HANDOVER.md) and [`AGENDA.md`](../ROADMAP.md), then run `python scripts\llm_wrapup.py --note "..."`.

### Why this doc exists

Codex Review #2 flagged the absence of CI as the highest-leverage release blocker. The user clarified that the laptop **is** production, so the equivalent gate is a single locally-runnable script. This doc makes that gate visible to every future LLM session and human contributor.


---

## Part 2 — Release Notes (cumulative, newest first)

*Source: `docs/RELEASE_NOTES.md` — original title: "Release Notes".*

## Release Notes

> **Audience** — report authors, maintainers, customers.
> **Format** — chronological, newest at top. Internal sprint detail belongs in [`HANDOVER.md`](../HANDOVER.md); this file is the public-facing summary.
> **Cross-refs** — full ticket history in [`docs/FEEDBACK_TRACKER.md`](CONTINUITY.md); doc network in [`docs/DOCUMENT_MAP.md`](INDEX.md).

---

### IDEA-039 — AI Insights gold-standard sprint (2026-04-30)

#### What's new

- AI Insights now renders KPI results as tiles, making the headline metrics easier to scan than the previous table layout.
- Report authors can configure `metricDirectionRules` so metrics like Return Rate or Days to Ship are evaluated correctly when lower values are better.
- A new `insightsDomainGuidance` setting lets authors tune AI Insights separately from shared Business Guidance.
- The Configure experience now uses a right-docked drawer, keeping setup close to the report without covering the full visual.
- Narrative sections now use a two-column card layout for faster reading across trends, regional details, risks, and recommended actions.
- Developers and power users can open a per-stage trace pane to inspect the assembled prompt and SQL for each insight stage.

#### What's fixed

- Time scope is now consistent across stages, so numbers agree between headline, KPI, trend, and detail sections.
- KPI prior values now show `N/A (no prior data)` when a comparison period is unavailable, instead of leaving the cell blank.
- Currency formatting is more stable in supervisor mode, preventing accidental drift from dollars to pounds in generated insights.
- Custom section headings are enforced more reliably, reducing cases where a section body appeared without its expected title.
- Direction arrows no longer duplicate, so KPI deltas render as a single clear indicator.
- Cache behavior now respects changes to `domainGuidance`, `genieFields`, `sendContextToGenie`, `host`, and `apiBaseUrl`.
- Data loading is more stable, preventing one insight stage from seeing zero rows while later stages see the correct data.

#### Behind the scenes

- The pipeline now applies stronger cross-stage consistency checks before rendering generated insight text.
- Cache-key parity was tightened so authoring changes trigger fresh AI output when they should.
- Two focused PBIP demo pages are included for single-space and supervisor scenarios.
- The trace pane exposes stage-level prompt and SQL detail to speed up troubleshooting without changing the customer-facing experience.

#### Setup-drawer polish (same release)

- Single entry point — the **Connected | Managed** status capsule opens the Configure drawer; the duplicate Configure pill was removed.
- Drawer densification — section badges, padding, and titles tightened; verbose section descriptions moved to hover tooltips while keeping a compact ≤7-word summary inline.
- Guided wizard pages — same compact-summary + hover-tooltip pattern applied to all 7 pages (Enabled features, Domain knowledge, AI Insights & analytics intelligence, Security posture, Multi-space, Trusted SQL examples, Review).
- Validate row buttons — shorter labels (`Check connection` instead of `Run Connectivity Check`) so both fit on a single row of the 380px drawer; styled with the canonical `.gn-btn--outline` + `.gn-btn--primary` family.
- Empty + error states — redesigned with abstract-icon empty card and red-bordered error card; the error state now preserves partial output below the alert when a mid-run stage fails.

#### Configuration reference (settings touched in this release)

| Setting | What it does |
|---|---|
| `metricDirectionRules` | Free-text rules describing inverted-good metrics + 🟢/🟡/🔴 thresholds. Used by the AI to color KPI cells per your domain. |
| `insightsDomainGuidance` | Insights-only override of shared Business Guidance. Empty falls back to `domainGuidance`. |
| `insightsDomain` | Short domain label (e.g. "Sales Performance") that colors the universal pipeline sections. |
| `insightsCustomSections` | JSON array of `{name, instruction}` entries woven into the universal arc. |
| `insightsAuthoringMode` | `manual` / `preset` / `ai-assisted` — which authoring path the pipeline takes. |

For deeper setup, see [`docs/REPORT_AUTHOR_GUIDE.md`](AUTHOR_GUIDE.md) and the [README's AI Insights section](../README.md#ai-insights).

---

### Earlier releases

Older releases are recorded in [`HANDOVER.md`](../HANDOVER.md) — search for the relevant Session number. Highlights:

- **Session 49** — IDEA-037 hybrid Insights authoring pipeline (4 phases) + initial 3 bug fixes (BUG-016/017 + IDEA-031/032).
- **Session 48** — IDEA-022 Setup Step 5 redesign, Section G Genie space sync, validation engine, JSON import/export.
- **Session 41** — IDEA-016 phase 2 (env-var loader for proxy profiles).
- **Session 30s** — Project memory discovery + audit phase, established tripwires.

Future releases will land at the top of this file with the same `What's new / What's fixed / Behind the scenes` shape.
