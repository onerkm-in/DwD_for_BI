# Power BI Sandbox

Use this sandbox to validate the report and the Databricks Genie custom visual without modifying the source PBIP files in the project root.

Compatibility notes:

- The custom visual code is browser-based and is intended to run in Power BI Desktop and Power BI Service.
- Power BI Desktop itself is a Windows product, so local desktop execution is Windows-only even though the sandbox prep script below is cross-platform.
- For macOS and Linux, the portable path is to build/package the visual and test through a proxy/gateway plus Power BI Service or a Windows test machine.

## What it does

The bootstrap script:

- packages the latest custom visual from `genieChatVisual`
- creates a clean disposable sandbox under `.sandbox/powerbi/GenieVisualSandbox`
- copies the sample `.pbip`, report, and semantic model into that sandbox
- refreshes the report's embedded `CustomVisuals` payload from the latest `.pbiviz`
- stages the packaged `.pbiviz` in an `imports` folder for fresh-instance testing

## Run it

```bash
cd /path/to/Databricks_Explore
node ./scripts/new-powerbi-sandbox.mjs --open-desktop
```

If you already built the visual and only want to refresh the sandbox copy:

```bash
node ./scripts/new-powerbi-sandbox.mjs --skip-build
```

Windows-only alternative:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\New-PowerBISandbox.ps1 -OpenDesktop
```

## Test flow

1. Open the sandbox PBIP in Power BI Desktop.
2. Verify the existing report page loads with the embedded custom visual.
3. Optionally import the `.pbiviz` from `.sandbox\powerbi\GenieVisualSandbox\imports\`.
4. Fill the visual's `Genie Settings` values.
   Use your full Databricks workspace URL for direct mode, such as AWS `https://dbc-xxxx.cloud.databricks.com` or Azure `https://adb-yourworkspace.region.azuredatabricks.net`.
5. If direct browser access is blocked, set `Optional - API Base URL Override` to a local or hosted proxy such as `http://localhost:8787` or `https://proxy.company.com`.
6. Wait for the visual status pill to settle at `Ready`.
7. Ask a few smoke-test questions, including a guided exploration run and a freeform follow-up.
8. Publish to a test workspace only after the local check passes.

## Local proxy

If Power BI Desktop blocks direct browser calls to Databricks, start the bundled proxy:

```bash
node ./scripts/genie-proxy.mjs --port=8787
```

Then set `Optional - API Base URL Override` to `http://localhost:8787`.

The proxy will use:

- the workspace URL and access token sent by the visual, or
- `DATABRICKS_HOST` and `DATABRICKS_TOKEN` from `.env` as fallbacks

## Notes

- The sandbox is disposable. Rerun the script whenever you want a clean copy.
- Publishing is still done from Power BI Desktop because workspace sign-in and destination selection are interactive.
- The script does not store tokens; continue entering those in the Power BI format pane.
