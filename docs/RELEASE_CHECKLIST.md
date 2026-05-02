# Release checklist (laptop = production)

> The maintainer's laptop workspace **is** the production environment for
> this project — there is no shared CI/CD pipeline. This file documents the
> repeatable local release gate so the green-or-red answer is reproducible.

## One command

```powershell
pwsh -NoProfile -File .\scripts\release-check.ps1
```

Returns exit code `0` only when every step below passes. Stops at the first
failure and prints which step failed.

## Steps the gate runs (in order)

1. **Visual install** — `npm ci` in `genieChatVisual/` (skipped if `node_modules` already present).
2. **Visual ESLint** — `--max-warnings=0` on `src/**/*.{ts,tsx}`.
3. **Visual TypeScript** — `tsc --noEmit`.
4. **Visual vitest** — full suite (currently 741/741).
5. **Proxy install** — `npm ci` in `proxy/` (skipped if `node_modules` already present).
6. **Proxy jest** — full suite (currently 112/112).
7. **Credentials scan** — `scripts\Check-Credentials.ps1` looks for plaintext PATs / tokens.
8. **Package** — `.\build.ps1` (lint + tsc + `pbiviz package`).
9. **Smoke (live)** — `smoke-full.ps1` + `smoke-rls-ols.ps1` against the configured Databricks workspace.

## When you can skip steps

| Flag | Use when |
|---|---|
| `-SkipSmoke` | No live Databricks creds available (e.g. offline laptop, secrets rotated). Only safe for non-release passes. |
| `-SkipPackage` | Pure correctness pass — you only want to know whether tests/lint/type are green. |
| `-SkipCredentials` | Working in a workspace you've already scanned this session and the diff doesn't touch config. |

A release pass — i.e. a build you intend to deploy to a PBIP — should run with **no skip flags** and end on `Release-check PASSED`.

## After the gate passes

1. Deploy the freshly-built `.pbiviz` to the active PBIP sandbox (`PBI/DwD_PBI_Demo.Report/`) per the routine in [`CLAUDE.md`](../CLAUDE.md#canonical-run-sequence-must-pass-before-every-commit).
2. Spot-check the visual in Power BI Desktop on both pages (`pg_genie_single`, `pg_supervisor`). The Codex Review #2 C7 live-test matrix lives in `docs/FEEDBACK_BY_COPILOT.md` (untracked since Session 53; original Review #1 retrievable via `git show 10aff09:docs/FEEDBACK_BY_COPILOT.md`).
3. Update [`HANDOVER.md`](../HANDOVER.md) and [`AGENDA.md`](../AGENDA.md), then run `python scripts\llm_wrapup.py --note "..."`.

## Why this doc exists

Codex Review #2 flagged the absence of CI as the highest-leverage release blocker. The user clarified that the laptop **is** production, so the equivalent gate is a single locally-runnable script. This doc makes that gate visible to every future LLM session and human contributor.
