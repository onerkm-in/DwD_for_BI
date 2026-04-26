# build.ps1
# Helper script to package the Power BI visual using the correct Node 20 version.
# Prepend Node 20 portable path to avoid pbiviz crashes on Node 24+.

$ErrorActionPreference = "Stop"

# 1. Path Configuration
$node20Path = "C:\Users\rajes\AppData\Local\node20"
$projectRoot = Get-Location
$visualDir = Join-Path $projectRoot "genieChatVisual"

Write-Host "`n[1/3] Setting Environment..." -ForegroundColor Cyan
if (Test-Path $node20Path) {
    $env:PATH = "$node20Path;$env:PATH"
    $version = node -v
    Write-Host "  Using Node $version from $node20Path" -ForegroundColor Green
} else {
    Write-Host "  WARNING: Node 20 path not found at $node20Path." -ForegroundColor Yellow
    Write-Host "  Proceeding with system default Node: $(node -v)" -ForegroundColor Gray
}

# Refuse Node 23+ outright. powerbi-visuals-tools 7.x crashes at
# WebPackWrap.configureAPIVersion under Node 24. Node 18-22 are supported.
$nodeMajor = [int](((node -v) -replace '^v','').Split('.')[0])
if ($nodeMajor -ge 23) {
    Write-Host "  ERROR: Node $nodeMajor detected. powerbi-visuals-tools 7.x supports Node 18-22 only." -ForegroundColor Red
    Write-Host "  Install Node 20 LTS portable to $node20Path and re-run." -ForegroundColor Red
    exit 1
}

# 2. Build Sequence
try {
    Write-Host "`n[2/3] Running Validation (Lint + TSC)..." -ForegroundColor Cyan
    Set-Location $visualDir
    
    Write-Host "  Running Lint..." -NoNewline
    npm run lint > $null
    Write-Host " [PASS]" -ForegroundColor Green
    
    Write-Host "  Running Type Check..." -NoNewline
    npx tsc --noEmit
    Write-Host " [PASS]" -ForegroundColor Green

    Write-Host "`n[3/3] Packaging Visual..." -ForegroundColor Cyan
    npm run package

    $pbiviz = Get-ChildItem "dist\*.pbiviz" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if ($pbiviz) {
        Write-Host "`nSUCCESS: Visual packaged to $($pbiviz.FullName)" -ForegroundColor Green
        Write-Host "Size: $([math]::Round($pbiviz.Length / 1KB, 1)) KB" -ForegroundColor Gray
    }

} catch {
    Write-Host "`nERROR: Build failed." -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
} finally {
    Set-Location $projectRoot
}
