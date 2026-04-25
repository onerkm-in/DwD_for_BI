param(
    [string]$WarehouseId = "6510da50329f1e85",
    [string]$WorkspaceHost = "https://dbc-f88d29ce-4aa2.cloud.databricks.com",
    [string]$ParentPath = "/Users/onerkm@gmail.com/genie-star-experiment",
    [string]$SqlFile = "sql/03_multispace_genie_views.sql",
    [string]$HistorySqlFile = "sql/04_chat_history_feedback.sql",
    [string]$TokenComment = "DwD multi-space local proxy",
    [switch]$RotateProxyToken
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$sqlPath = Join-Path $root $SqlFile
$historySqlPath = Join-Path $root $HistorySqlFile
$tmpDir = Join-Path $root ".tmp"
New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null

function Invoke-DbxJson {
    param(
        [Parameter(Mandatory)] [string[]] $Args,
        [object] $Body
    )
    $payloadPath = $null
    try {
        $allArgs = @($Args)
        if ($null -ne $Body) {
            $payloadPath = Join-Path $tmpDir ("dbx-payload-{0}.json" -f ([guid]::NewGuid().ToString("N")))
            $Body | ConvertTo-Json -Depth 50 | Set-Content -LiteralPath $payloadPath -Encoding UTF8
            $allArgs += @("--json", "@$payloadPath")
        }
        $raw = & databricks @allArgs 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "databricks $($allArgs -join ' ') failed:`n$raw"
        }
        $text = ($raw | Out-String).Trim()
        if ([string]::IsNullOrWhiteSpace($text)) { return $null }
        return $text | ConvertFrom-Json
    } finally {
        if ($payloadPath -and (Test-Path $payloadPath)) {
            Remove-Item -LiteralPath $payloadPath -Force
        }
    }
}

function Invoke-SqlStatement {
    param(
        [Parameter(Mandatory)] [string] $Statement,
        [Parameter(Mandatory)] [string] $Label
    )
    Write-Host "[SQL] $Label"
    $submit = Invoke-DbxJson -Args @("api", "post", "/api/2.0/sql/statements", "--output", "json") -Body @{
        warehouse_id = $WarehouseId
        statement = $Statement
        wait_timeout = "50s"
        on_wait_timeout = "CONTINUE"
    }
    $statementId = $submit.statement_id
    $state = $submit.status.state
    while ($state -in @("PENDING", "RUNNING")) {
        Start-Sleep -Seconds 2
        $submit = Invoke-DbxJson -Args @("api", "get", "/api/2.0/sql/statements/$statementId", "--output", "json")
        $state = $submit.status.state
    }
    if ($state -ne "SUCCEEDED") {
        $msg = $submit.status.error.message
        throw "SQL failed [$Label]: $state $msg"
    }
}

function Split-SqlStatements {
    param([string]$Path)
    $raw = Get-Content -LiteralPath $Path -Raw
    $parts = [regex]::Split($raw, "(?im)^\s*(?=CREATE OR REPLACE|INSERT OVERWRITE)")
    foreach ($part in $parts) {
        $statement = $part.Trim()
        if (-not $statement) { continue }
        if ($statement -notmatch "(?im)^\s*(CREATE OR REPLACE|INSERT OVERWRITE)") { continue }
        $statement = $statement.TrimEnd(";").Trim()
        $first = (($statement -split "`r?`n") | Where-Object { $_.Trim() -and -not $_.TrimStart().StartsWith("--") } | Select-Object -First 1)
        [pscustomobject]@{ Label = $first; Statement = $statement }
    }
}

function New-SerializedSpace {
    param(
        [Parameter(Mandatory)] [array] $Tables,
        [Parameter(Mandatory)] [string] $Instructions,
        [Parameter(Mandatory)] [string[]] $Questions
    )
    $serialized = @{
        version = 2
        config = @{
            sample_questions = @($Questions | ForEach-Object {
                @{ id = ([guid]::NewGuid().ToString("N")); question = @($_) }
            })
        }
        data_sources = @{
            tables = @($Tables | Sort-Object Identifier | ForEach-Object {
                @{ identifier = $_.Identifier; description = @($_.Description) }
            })
        }
        instructions = @{
            text_instructions = @(
                @{ id = ([guid]::NewGuid().ToString("N")); content = @($Instructions) }
            )
        }
    }
    return ($serialized | ConvertTo-Json -Depth 50 -Compress)
}

function Upsert-GenieSpace {
    param(
        [Parameter(Mandatory)] [string] $Title,
        [Parameter(Mandatory)] [string] $Description,
        [Parameter(Mandatory)] [string] $SerializedSpace
    )
    $spaces = Invoke-DbxJson -Args @("genie", "list-spaces", "--output", "json")
    $existing = @($spaces.spaces | Where-Object { $_.title -eq $Title } | Select-Object -First 1)
    if ($existing.Count -gt 0) {
        Write-Host "[GENIE] Updating $Title ($($existing[0].space_id))"
        $updated = Invoke-DbxJson -Args @(
            "genie", "update-space", $existing[0].space_id,
            "--warehouse-id", $WarehouseId,
            "--title", $Title,
            "--description", $Description,
            "--serialized-space", $SerializedSpace,
            "--output", "json"
        )
        return $updated
    }

    Write-Host "[GENIE] Creating $Title"
    $created = Invoke-DbxJson -Args @(
        "genie", "create-space", $WarehouseId, $SerializedSpace,
        "--parent-path", $ParentPath,
        "--title", $Title,
        "--description", $Description,
        "--output", "json"
    )
    return $created
}

Write-Host "== Databricks identity =="
& databricks current-user me

Write-Host "`n== Deploy UC synthetic tables and views =="
$statements = @(Split-SqlStatements -Path $sqlPath)
Write-Host "Found $($statements.Count) statements in $SqlFile"
foreach ($item in $statements) {
    Invoke-SqlStatement -Statement $item.Statement -Label $item.Label
}
if (Test-Path $historySqlPath) {
    Write-Host "`n== Deploy chat history table =="
    foreach ($item in @(Split-SqlStatements -Path $historySqlPath)) {
        Invoke-SqlStatement -Statement $item.Statement -Label $item.Label
    }
}

Write-Host "`n== Ensure Genie parent folder =="
Invoke-DbxJson -Args @("api", "post", "/api/2.0/workspace/mkdirs", "--output", "json") -Body @{ path = $ParentPath } | Out-Null

$spacesToCreate = @(
    @{
        Key = "sales"
        Title = "Sample Superstore - Sales Performance"
        Description = "Sales, profit, margin, product, customer, and regional performance over Sample Superstore."
        Tables = @(
            @{ Identifier = "workspace.databrickspractice.vw_genie_sales_performance"; Description = "Line-item sales-performance view. Use for sales, profit, margin, products, categories, customers, regions, discounts, returns flags, and time trends." }
        )
        Instructions = @"
This Genie space answers sales-performance questions over Sample Superstore.

Use `workspace.databrickspractice.vw_genie_sales_performance` as the primary table.
Grain is one row per order line item.

Metric rules:
- Total Sales = SUM(sales)
- Total Profit = SUM(profit)
- Profit Margin = SUM(profit) / SUM(sales)
- Order Count = COUNT(DISTINCT order_id)
- Quantity = SUM(quantity)
- Return Rate = COUNT(DISTINCT CASE WHEN is_returned THEN order_id END) / COUNT(DISTINCT order_id)

Use order_date/order_year/order_month for time analysis. Use category and sub_category for product analysis.
Never invent values; all numbers must be computed from the view.
"@
        Questions = @(
            "What are total sales, profit, and profit margin by region?",
            "Show monthly sales trend by category.",
            "Which sub-categories have the lowest profit margin?",
            "Who are the top 10 customers by total sales?",
            "What is return rate by category?"
        )
    },
    @{
        Key = "customer"
        Title = "Sample Superstore - Customer and Returns"
        Description = "Customer experience, returns, synthetic NPS, complaints, and churn-risk analysis aligned to Sample Superstore."
        Tables = @(
            @{ Identifier = "workspace.databrickspractice.vw_genie_customer_returns"; Description = "Customer and returns view enriched with synthetic monthly NPS, complaints, survey responses, and churn risk by region and segment." },
            @{ Identifier = "workspace.databrickspractice.sample_customer_experience_monthly"; Description = "Synthetic customer-experience metric table at region x segment x month grain." }
        )
        Instructions = @"
This Genie space answers customer, returns, complaints, NPS, and churn-risk questions.

Preferred table: `workspace.databrickspractice.vw_genie_customer_returns`.
Customer-experience metrics are synthetic but deterministic and aligned to Sample Superstore region, segment, year, and month.

Metric rules:
- Returned Sales = SUM(CASE WHEN is_returned THEN sales ELSE 0 END)
- Return Rate = COUNT(DISTINCT CASE WHEN is_returned THEN order_id END) / COUNT(DISTINCT order_id)
- NPS Score = AVG(nps_score) unless the user asks for monthly detail.
- Complaint Rate = SUM(complaint_count) / SUM(survey_responses)
- Churn Risk = AVG(churn_risk_score)

For customer ranking, aggregate by customer_id/customer_name. For experience analysis, aggregate at month, region, and segment.
"@
        Questions = @(
            "Which customer segment has the highest return rate?",
            "Show NPS trend by region.",
            "Which regions have the highest complaint rate?",
            "Rank customers by returned sales.",
            "What is churn risk by segment?"
        )
    },
    @{
        Key = "ops"
        Title = "Sample Superstore - Targets Fulfillment HSE"
        Description = "Monthly targets, fulfillment performance, synthetic incidents, near misses, on-time rate, and operational risk."
        Tables = @(
            @{ Identifier = "workspace.databrickspractice.vw_genie_targets_fulfillment_hse"; Description = "Monthly region x category surface combining actuals, targets, fulfillment, and synthetic HSE-style metrics." },
            @{ Identifier = "workspace.databrickspractice.sample_fulfillment_hse_monthly"; Description = "Synthetic fulfillment and HSE-style metrics by region x category x month." },
            @{ Identifier = "workspace.databrickspractice.vw_smpl_fct_sales_targets"; Description = "Sales and profit targets at region x category x month grain." }
        )
        Instructions = @"
This Genie space answers target-attainment, fulfillment, and HSE-style operational-risk questions.

Preferred table: `workspace.databrickspractice.vw_genie_targets_fulfillment_hse`.
Grain is region x category x month. The HSE columns are synthetic, deterministic, and parallel to Sample Superstore dimensions.

Metric rules:
- Target Attainment = SUM(actual_sales) / SUM(target_sales)
- Profit Target Attainment = SUM(actual_profit) / SUM(target_profit)
- On-Time Rate = 1 - SUM(delayed_shipment_count) / SUM(shipment_count)
- Incident Rate = SUM(incident_count) / SUM(shipment_count)
- Near-Miss Rate = SUM(near_miss_count) / SUM(shipment_count)
- HSE Risk Score = weighted average of hse_risk_score by shipment_count when comparing regions, categories, or months.

Use metric_date/metric_year/metric_month for time trends. Never mix daily order-grain logic into this monthly space.
Do not ask clarifying questions for common dashboard requests. If a question is ambiguous, choose the most business-useful interpretation, state the assumption briefly, and answer.
"@
        Questions = @(
            "What is target attainment by region for the latest year?",
            "Which region and category has the highest HSE risk score?",
            "Show on-time rate trend by region.",
            "Compare incidents and near misses by category.",
            "Which slices missed target and had high operational risk?"
        )
    }
)

Write-Host "`n== Create/update Genie spaces =="
$spaceResults = @()
foreach ($space in $spacesToCreate) {
    $serialized = New-SerializedSpace -Tables $space.Tables -Instructions $space.Instructions -Questions $space.Questions
    $result = Upsert-GenieSpace -Title $space.Title -Description $space.Description -SerializedSpace $serialized
    $spaceId = $result.space_id
    if (-not $spaceId) { $spaceId = $result.spaceId }
    $spaceResults += [pscustomobject]@{
        key = $space.Key
        title = $space.Title
        spaceId = $spaceId
    }
}

Write-Host "`n== Create local proxy/config.json =="
$configPath = Join-Path $root "proxy/config.json"
$existingToken = $null
if ((-not $RotateProxyToken) -and (Test-Path $configPath)) {
    try {
        $existingConfig = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
        $existingToken = $existingConfig.profiles.default.token
    } catch {
        $existingToken = $null
    }
}
$token = $existingToken
if (-not $token) {
    $token = (& databricks tokens create --lifetime-seconds 604800 --comment "$TokenComment $(Get-Date -Format yyyy-MM-dd)" --output json | ConvertFrom-Json).token_value
}
$profileMap = @{}
foreach ($space in $spaceResults) {
    $profileMap[$space.key] = @{
        host = $WorkspaceHost
        token = $token
        spaceId = $space.spaceId
        warehouseId = $WarehouseId
    }
}
$hse = (Invoke-DbxJson -Args @("genie", "list-spaces", "--output", "json")).spaces | Where-Object { $_.title -eq "Sample Super Store HSE" } | Select-Object -First 1
if ($hse) {
    $profileMap["hse"] = @{
        host = $WorkspaceHost
        token = $token
        spaceId = $hse.space_id
        warehouseId = $WarehouseId
    }
    $profileMap["default"] = $profileMap["hse"]
} else {
    $profileMap["default"] = $profileMap["sales"]
}

$config = @{
    port = 8787
    feedbackLog = "feedback.log"
    profiles = $profileMap
}
$config | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath $configPath -Encoding UTF8

$manifestPath = Join-Path $root "docs/multispace-genie-spaces.json"
$spaceResults | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $manifestPath -Encoding UTF8

Write-Host "`n== Result =="
$spaceResults | Format-Table -AutoSize
Write-Host "Wrote gitignored proxy config: $configPath"
Write-Host "Wrote manifest: $manifestPath"
