# Focused HSE smoke - run directly to avoid script-block scope issues
$ErrorActionPreference = 'Stop'
$t0 = Get-Date
$payload = '{"profile":"hse","content":"Reply with exactly the word PONG and nothing else.","contextText":""}'
Write-Host "=== POST /assistant/conversations/start (hse) ==="
$start = Invoke-RestMethod -Method POST -Uri "http://localhost:8787/assistant/conversations/start" -ContentType 'application/json' -Body $payload -TimeoutSec 60
$start | ConvertTo-Json -Depth 6

$convId = $start.conversation_id
if (-not $convId) { $convId = $start.conversation.id }
$msgId  = $start.message_id
if (-not $msgId) { $msgId = $start.message.id }
Write-Host "convId=$convId msgId=$msgId"

$pollUrl = "http://localhost:8787/assistant/conversations/$convId/messages/${msgId}?profile=hse"
Write-Host "=== poll $pollUrl (up to 120s) ==="
$final = $null
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Seconds 3
    try {
        $r = Invoke-RestMethod -Uri $pollUrl -TimeoutSec 30
        Write-Host ("[{0:D2}] status={1}" -f $i, $r.status)
        if ($r.status -in @('COMPLETED','FAILED','CANCELLED')) {
            $final = $r
            break
        }
    } catch {
        Write-Host "poll err: $($_.Exception.Message)"
    }
}

$t1 = Get-Date
$elapsed = [int]($t1 - $t0).TotalSeconds
if ($null -eq $final) {
    Write-Host "TIMEOUT after ${elapsed}s"
    exit 2
}

Write-Host ("=== DONE status={0} elapsed={1}s ===" -f $final.status, $elapsed)
Write-Host "content:"
Write-Host $final.content
if ($final.error) {
    Write-Host "error:"
    $final.error | ConvertTo-Json -Depth 4
}
if ($final.attachments) {
    Write-Host "attachments-count:"
    Write-Host $final.attachments.Count
}
