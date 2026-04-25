
# ============================================================
# smoke-progressive.ps1
# Progressive Complexity Smoke Test — DwD AI Assistant
# Tests: Individual spaces + Supervisor (hybrid/fusion/composite)
# Complexity Tiers: Medium → High → Higher → Ultra-High
# Compatible with PowerShell 5.1 and 7.x
# ============================================================
param(
    [string]$ProxyUrl   = "http://127.0.0.1:8787",
    [string]$Timeout    = "120",   # seconds per question
    [switch]$Verbose
)

$ErrorActionPreference = "SilentlyContinue"
$totalPass = 0
$totalFail = 0
$results   = @()
$startAll  = Get-Date

function Write-Banner($text) {
    $line = "=" * 70
    Write-Host "`n$line" -ForegroundColor Cyan
    Write-Host "  $text" -ForegroundColor Cyan
    Write-Host "$line" -ForegroundColor Cyan
}

function Write-Section($text) {
    Write-Host "`n--- $text ---" -ForegroundColor Yellow
}

function Invoke-ProxyPost($url, $body) {
    $json = $body | ConvertTo-Json -Compress
    try {
        $resp = Invoke-RestMethod -Method POST -Uri $url `
            -ContentType "application/json" `
            -Body $json `
            -TimeoutSec ([int]$Timeout)
        return @{ ok = $true; data = $resp }
    } catch {
        return @{ ok = $false; error = $_.Exception.Message }
    }
}

function Invoke-ProxyGet($url) {
    try {
        $resp = Invoke-RestMethod -Method GET -Uri $url -TimeoutSec 30
        return @{ ok = $true; data = $resp }
    } catch {
        return @{ ok = $false; error = $_.Exception.Message }
    }
}

function Test-Question {
    param(
        [string]$Label,
        [string]$Profile,
        [string]$Question,
        [string]$Tier,
        [string]$Kind
    )

    $t0   = Get-Date
    $mode = if ($Profile -eq "supervisor") { "supervisor" } else { "assistant" }
    $url  = "$ProxyUrl/$mode/conversations/start"

    $body = @{
        assistantProfile = $Profile
        content          = $Question
        contextText      = ""
    }

    Write-Host "`n[$Tier] [$Kind] " -NoNewline -ForegroundColor Magenta
    Write-Host "$Label" -ForegroundColor White
    Write-Host "  Q: " -NoNewline -ForegroundColor DarkGray
    $short = if ($Question.Length -gt 120) { $Question.Substring(0,120) + "..." } else { $Question }
    Write-Host $short -ForegroundColor Gray

    $r = Invoke-ProxyPost $url $body
    $elapsed = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1)

    if (-not $r.ok) {
        Write-Host "  [FAIL] ($elapsed s) - $($r.error)" -ForegroundColor Red
        $script:totalFail++
        $script:results += [PSCustomObject]@{
            Tier=$Tier; Kind=$Kind; Label=$Label; Profile=$Profile
            Status="FAIL"; Elapsed=$elapsed; Answer=""; Error=$r.error
        }
        return
    }

    $data   = $r.data
    $status = if ($null -ne $data.status) { $data.status } else { "UNKNOWN" }
    
    if ($mode -eq "assistant") {
        $convId = if ($null -ne $data.conversation_id) { $data.conversation_id } else { $data.conversationId }
        $msgId  = if ($null -ne $data.message_id) { $data.message_id } else { $data.messageId }
        
        if ($null -ne $convId -and $null -ne $msgId) {
            $deadline = (Get-Date).AddSeconds([int]$Timeout)
            do {
                Start-Sleep -Seconds 4
                $pollResp = Invoke-ProxyGet "$ProxyUrl/assistant/conversations/$convId/messages/$($msgId)?assistantProfile=$Profile"
                if (-not $pollResp.ok) { break }
                $status = if ($null -ne $pollResp.data.status) { $pollResp.data.status } else { "UNKNOWN" }
            } while ($status -ne "COMPLETED" -and $status -ne "FAILED" -and $status -ne "CANCELLED" -and (Get-Date) -lt $deadline)
            if ($pollResp.ok) { $data = $pollResp.data }
        }
    } else {
        $status = "COMPLETED"
    }

    $answer = ""
    if ($null -ne $data.content) { $answer = [string]$data.content }
    elseif ($null -ne $data.attachments) {
        foreach ($att in $data.attachments) {
            if ($null -ne $att.text) {
                if ($null -ne $att.text.content) { $answer += [string]$att.text.content + " " }
                elseif ($att.text -is [string]) { $answer += $att.text + " " }
            }
        }
    }
    $answer = $answer.Trim()

    $elapsed = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1)
    $words   = if ($answer) { ($answer -split '\s+').Count } else { 0 }

    if ($status -eq "COMPLETED" -and $words -gt 3) {
        Write-Host "  [PASS] ($elapsed s, $words words)" -ForegroundColor Green
        $preview = if ($answer.Length -gt 180) { $answer.Substring(0,180) + "..." } else { $answer }
        Write-Host "  A: $preview" -ForegroundColor DarkGray
        $script:totalPass++
        $script:results += [PSCustomObject]@{
            Tier=$Tier; Kind=$Kind; Label=$Label; Profile=$Profile
            Status="PASS"; Elapsed=$elapsed; Answer=$answer.Substring(0,[math]::Min(500,$answer.Length)); Error=""
        }
    } else {
        $errMsg = if ($answer) { $answer } else { "status=$status, no answer" }
        Write-Host "  [FAIL] ($elapsed s) - $errMsg" -ForegroundColor Red
        $script:totalFail++
        $script:results += [PSCustomObject]@{
            Tier=$Tier; Kind=$Kind; Label=$Label; Profile=$Profile
            Status="FAIL"; Elapsed=$elapsed; Answer=$answer.Substring(0,[math]::Min(300,$answer.Length)); Error=$errMsg
        }
    }
}

# ============================================================
# 0. HEALTH CHECKS
# ============================================================
Write-Banner "0 - HEALTH CHECKS"
foreach ($ep in @("/health", "/supervisor/health")) {
    $r = Invoke-ProxyGet "$ProxyUrl$ep"
    if ($r.ok) {
        Write-Host "  OK: $ep" -ForegroundColor Green
    } else {
        Write-Host "  ERROR: $ep - $($r.error)" -ForegroundColor Red
    }
}

# ============================================================
# TIER 1 - MEDIUM
# ============================================================
Write-Banner "TIER 1 - MEDIUM"
Write-Section "Sales Space"
Test-Question -Label "Top 5 products by revenue" -Profile "sales" -Tier "MEDIUM" -Kind "single" -Question "Which are the top 5 products by total revenue? Show revenue and rank."
Test-Question -Label "Monthly sales trend" -Profile "sales" -Tier "MEDIUM" -Kind "single" -Question "What is the monthly sales revenue trend for the most recent 6 months? Include month, revenue, and direction (up/down)."
Test-Question -Label "Sales by region" -Profile "sales" -Tier "MEDIUM" -Kind "single" -Question "Break down total sales by region. Which region is the top performer and which is lowest?"

Write-Section "Customer Space"
Test-Question -Label "Return rate by category" -Profile "customer" -Tier "MEDIUM" -Kind "single" -Question "What is the product return rate by category? List top 3 categories with highest returns."
Test-Question -Label "Customer segments" -Profile "customer" -Tier "MEDIUM" -Kind "single" -Question "How many customers fall into each segment (Consumer, Corporate, Home Office)? Show counts and revenue per segment."

Write-Section "Ops/HSE Space"
Test-Question -Label "Fulfillment rate" -Profile "ops" -Tier "MEDIUM" -Kind "single" -Question "What is the overall order fulfillment rate? Are there any categories below target?"
Test-Question -Label "HSE incidents summary" -Profile "hse" -Tier "MEDIUM" -Kind "single" -Question "Summarize total HSE incidents and near-misses. What is the trend - improving or worsening?"

# ============================================================
# TIER 2 - HIGH
# ============================================================
Write-Banner "TIER 2 - HIGH"
Write-Section "Sales - High Complexity"
Test-Question -Label "Profit margin vs revenue correlation" -Profile "sales" -Tier "HIGH" -Kind "single" -Question "For the top 10 products by revenue, show their profit margin. Is there a relationship between high revenue and high margin? List any outliers."
Test-Question -Label "Category performance YoY" -Profile "sales" -Tier "HIGH" -Kind "single" -Question "Compare total sales by product category year-over-year. Which category grew the most and which declined? Show percentage change."

Write-Section "Customer - High Complexity"
Test-Question -Label "Churn-risk customers" -Profile "customer" -Tier "HIGH" -Kind "single" -Question "Identify customers with high return rates (>3 returns) who also have declining order frequency. How many are at churn risk? Which segment dominates?"
Test-Question -Label "NPS and revenue correlation" -Profile "customer" -Tier "HIGH" -Kind "single" -Question "Is there a correlation between customer NPS score or satisfaction and their revenue contribution? Show high-NPS vs low-NPS revenue comparison."

Write-Section "Ops - High Complexity"
Test-Question -Label "Shipping delay root cause" -Profile "ops" -Tier "HIGH" -Kind "single" -Question "What are the top 3 root causes of shipping delays? Which region or carrier has the worst on-time delivery rate?"
Test-Question -Label "Fulfillment vs target gap" -Profile "ops" -Tier "HIGH" -Kind "single" -Question "Compare actual fulfillment rate against target for each product category. Which categories have the largest gap from target? Rank them."

# ============================================================
# TIER 3 - HIGHER
# ============================================================
Write-Banner "TIER 3 - HIGHER"
Test-Question -Label "Sales + Customer hybrid" -Profile "supervisor" -Tier "HIGHER" -Kind "hybrid" -Question "Which product categories generate the most revenue AND have the highest return rates? Cross-reference sales revenue and customer return data to identify the risk-reward categories that need attention."
Test-Question -Label "Sales + Ops hybrid" -Profile "supervisor" -Tier "HIGHER" -Kind "hybrid" -Question "For the top 5 revenue-generating product categories, what is their fulfillment rate and shipping delay profile? Where is strong sales performance undermined by operational execution?"
Test-Question -Label "Customer + Ops hybrid" -Profile "supervisor" -Tier "HIGHER" -Kind "hybrid" -Question "Identify which customer segments are most affected by shipping delays and high return rates simultaneously. Are the same customers experiencing both operational failures and product dissatisfaction?"

# ============================================================
# TIER 4 - ULTRA-HIGH
# ============================================================
Write-Banner "TIER 4 - ULTRA-HIGH"
Test-Question -Label "COMPOSITE: Business health scorecard" -Profile "supervisor" -Tier "ULTRA" -Kind "composite" -Question "Produce a full business health scorecard across all domains: (1) Sales: top revenue category, margin trend, YoY growth. (2) Customer: return rate, churn risk count, segment NPS. (3) Ops: fulfillment rate vs target, average shipping delay. (4) HSE: total incidents, near-miss rate, trend direction. Score each domain Green/Amber/Red and give one recommended action per domain."
Test-Question -Label "FUSION: Revenue leakage analysis" -Profile "supervisor" -Tier "ULTRA" -Kind "fusion" -Question "Identify total revenue leakage across the business: combine returns value (customer), unfulfilled orders value (ops), and lowest-margin products (sales). Which single intervention would recover the most revenue? Quantify it."
Test-Question -Label "COMPOSITE: Executive risk dashboard" -Profile "supervisor" -Tier "ULTRA" -Kind "composite" -Question "You are preparing a risk briefing for the board. Synthesise: (a) top 3 customer churn risks by segment and revenue exposure, (b) top 3 operational failure points and their cost impact, (c) top 3 HSE risks and regulatory exposure, (d) overall sales trajectory risk. Present as a prioritized risk register with likelihood and impact for each."

# ============================================================
# SUMMARY
# ============================================================
Write-Banner "SMOKE TEST RESULTS SUMMARY"
$totalElapsed = [math]::Round(((Get-Date) - $startAll).TotalSeconds, 1)
$total = $totalPass + $totalFail
Write-Host ""
Write-Host "  Total questions : $total"
Write-Host "  Passed          : $totalPass" -ForegroundColor Green
$failColor = if ($totalFail -gt 0) { "Red" } else { "Green" }
Write-Host "  Failed          : $totalFail" -ForegroundColor $failColor
Write-Host "  Total time      : $($totalElapsed)s"

# Per-tier breakdown
Write-Host "`n  Per-tier breakdown:" -ForegroundColor Cyan
foreach ($tier in @("MEDIUM","HIGH","HIGHER","ULTRA")) {
    $tierResults = $results | Where-Object { $_.Tier -eq $tier }
    if ($null -ne $tierResults -and $tierResults.Count -gt 0) {
        $tp = ($tierResults | Where-Object { $_.Status -eq "PASS" }).Count
        $tf = ($tierResults | Where-Object { $_.Status -eq "FAIL" }).Count
        $avgT = [math]::Round(($tierResults | Measure-Object -Property Elapsed -Average).Average, 1)
        Write-Host "    $tier - Pass: $tp  Fail: $tf  Avg: $($avgT)s"
    }
}

# Export CSV
$csvPath = "$PSScriptRoot\smoke-progressive-results.csv"
$results | Export-Csv -Path $csvPath -NoTypeInformation -Force
Write-Host "`n  Results saved to $csvPath" -ForegroundColor DarkGray

if ($totalFail -eq 0) {
    Write-Host "`n  SUCCESS - Custom visual is smoke-test ready!" -ForegroundColor Green
} else {
    Write-Host "`n  FINISHED - $totalFail question(s) failed. Check logs." -ForegroundColor Yellow
}
