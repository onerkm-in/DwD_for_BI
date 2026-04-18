param(
    [string]$SandboxName = "GenieVisualSandbox",
    [switch]$SkipBuild,
    [switch]$OpenDesktop
)

$ErrorActionPreference = "Stop"

function Write-Step {
    param([string]$Message)
    Write-Host "[sandbox] $Message"
}

function Get-PowerBIDesktopPath {
    $candidates = @(
        (Join-Path $env:ProgramFiles "Microsoft Power BI Desktop\bin\PBIDesktop.exe"),
        (Join-Path ${env:ProgramFiles(x86)} "Microsoft Power BI Desktop\bin\PBIDesktop.exe"),
        (Join-Path $env:LocalAppData "Microsoft\WindowsApps\PBIDesktop.exe")
    ) | Where-Object { $_ -and (Test-Path $_) }

    if ($candidates.Count -gt 0) {
        return $candidates[0]
    }

    return $null
}

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$visualRoot = Join-Path $projectRoot "genieChatVisual"
$samplePbip = Join-Path $projectRoot "SampleSuperStoreAnalysis.pbip"
$sampleReportDir = Join-Path $projectRoot "SampleSuperStoreAnalysis.Report"
$sampleModelDir = Join-Path $projectRoot "SampleSuperStoreAnalysis.SemanticModel"
$sandboxRoot = Join-Path $projectRoot ".sandbox\powerbi\$SandboxName"
$sandboxImportsDir = Join-Path $sandboxRoot "imports"
$sandboxPbip = Join-Path $sandboxRoot "SampleSuperStoreAnalysis.pbip"
$sandboxReportDir = Join-Path $sandboxRoot "SampleSuperStoreAnalysis.Report"
$sandboxVisualsDir = Join-Path $sandboxReportDir "CustomVisuals"

foreach ($requiredPath in @($visualRoot, $samplePbip, $sampleReportDir, $sampleModelDir)) {
    if (-not (Test-Path $requiredPath)) {
        throw "Required path not found: $requiredPath"
    }
}

if (-not $SkipBuild) {
    Write-Step "Packaging the custom visual"
    Push-Location $visualRoot
    try {
        & npm run package | Out-Host
    }
    finally {
        Pop-Location
    }
}

$pbivizMeta = Get-Content (Join-Path $visualRoot "pbiviz.json") -Raw | ConvertFrom-Json
$visualGuid = $pbivizMeta.visual.guid
$distDir = Join-Path $visualRoot "dist"
$latestPbiviz = Get-ChildItem -Path $distDir -Filter "*.pbiviz" |
    Sort-Object LastWriteTimeUtc -Descending |
    Select-Object -First 1

if (-not $latestPbiviz) {
    throw "No .pbiviz package found in $distDir"
}

Write-Step "Refreshing sandbox folder at $sandboxRoot"
if (Test-Path $sandboxRoot) {
    Remove-Item $sandboxRoot -Recurse -Force
}

New-Item -ItemType Directory -Path $sandboxRoot | Out-Null
New-Item -ItemType Directory -Path $sandboxImportsDir | Out-Null

Copy-Item $samplePbip $sandboxPbip
Copy-Item $sampleReportDir $sandboxReportDir -Recurse
Copy-Item $sampleModelDir (Join-Path $sandboxRoot "SampleSuperStoreAnalysis.SemanticModel") -Recurse
Copy-Item $latestPbiviz.FullName (Join-Path $sandboxImportsDir $latestPbiviz.Name)

$embeddedVisualDir = Join-Path $sandboxVisualsDir $visualGuid
if (Test-Path $embeddedVisualDir) {
    Remove-Item $embeddedVisualDir -Recurse -Force
}
New-Item -ItemType Directory -Path $embeddedVisualDir | Out-Null

Write-Step "Updating embedded report visual from $($latestPbiviz.Name)"
tar -xf $latestPbiviz.FullName -C $embeddedVisualDir

$readmePath = Join-Path $sandboxRoot "README.txt"
$readme = @"
Power BI sandbox created on $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")

Files:
- PBIP project: $sandboxPbip
- Embedded custom visual folder: $embeddedVisualDir
- Importable .pbiviz package: $(Join-Path $sandboxImportsDir $latestPbiviz.Name)

Suggested validation flow:
1. Open the PBIP project in Power BI Desktop.
2. Confirm the existing Databricks Genie visual loads on the report page.
3. If you want to test a brand new visual instance, import the .pbiviz package from the imports folder.
4. Fill the visual's Genie Settings in the format pane.
5. Wait for the visual status to show Ready, then run a guided action and a freeform follow-up.
6. Publish from Power BI Desktop to your test workspace when the local smoke test passes.

Notes:
- This sandbox is disposable and can be recreated by rerunning scripts\New-PowerBISandbox.ps1.
- The main project files remain untouched.
"@
Set-Content -Path $readmePath -Value $readme

Write-Step "Sandbox ready"
Write-Host ""
Write-Host "PBIP: $sandboxPbip"
Write-Host "PBIVIZ: $(Join-Path $sandboxImportsDir $latestPbiviz.Name)"
Write-Host "README: $readmePath"

if ($OpenDesktop) {
    $powerBiDesktop = Get-PowerBIDesktopPath

    if ($powerBiDesktop) {
        Write-Step "Opening Power BI Desktop"
        Start-Process -FilePath $powerBiDesktop -ArgumentList "`"$sandboxPbip`""
    }
    else {
        Write-Warning "Power BI Desktop was not found automatically. Open this file manually: $sandboxPbip"
    }
}
