# Corrected full smoke test: uses assistantProfile (camelCase) as the proxy expects
$ErrorActionPreference = 'Stop'
$results = @()

function Add-Result { param($label, $latency, $status, $detail, $verdict)
    $script:results += [pscustomobject]@{
        Label = $label
        Latency = $latency
        Status = $status
        Detail = ($detail -replace "`r?`n", " " | Out-String).Trim().Substring(0, [Math]::Min(140, ($detail -replace "`r?`n", " ").Length))
        Verdict = $verdict
    }
}

function Poll { param($convId, $msgId, $profile, $maxSeconds = 120)
    $u = "http://127.0.0.1:8787/assistant/conversations/$convId/messages/${msgId}?assistantProfile=$profile"
    $deadline = (Get-Date).AddSeconds($maxSeconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $r = Invoke-RestMethod -Uri $u -TimeoutSec 30
            if ($r.status -in @('COMPLETED','FAILED','CANCELLED')) { return $r }
        } catch { }
        Start-Sleep -Seconds 3
    }
    return $null
}

function Extract-Text { param($msg)
    if ($null -eq $msg) { return "(null)" }
    $txt = $msg.content
    if ([string]::IsNullOrWhiteSpace($txt) -and $msg.attachments) {
        foreach ($a in $msg.attachments) {
            if ($a.text -and $a.text.content) { $txt = $a.text.content; break }
            if ($a.query -and $a.query.description) { $txt = $a.query.description; break }
        }
    }
    return $txt
}

# T1 health
$t = Get-Date
$h = Invoke-RestMethod http://127.0.0.1:8787/health -TimeoutSec 5
$lat = [Math]::Round(((Get-Date) - $t).TotalSeconds, 2)
$pass = ($h.ok -eq $true -and $h.profiles -contains 'default' -and $h.profiles -contains 'hse')
Add-Result 'T1 health' $lat 200 (($h | ConvertTo-Json -Compress)) ($(if ($pass) {'PASS'} else {'FAIL'}))

# T2 warehouse status
$t = Get-Date
$w = Invoke-RestMethod "http://127.0.0.1:8787/warehouse/status?assistantProfile=default" -TimeoutSec 15
$lat = [Math]::Round(((Get-Date) - $t).TotalSeconds, 2)
Add-Result 'T2 warehouse/default' $lat 200 (($w | ConvertTo-Json -Compress)) 'PASS'

# T3 default roundtrip
Start-Sleep 2
$t = Get-Date
$body = '{"assistantProfile":"default","content":"Reply with exactly the word PING and nothing else.","contextText":""}'
$s = Invoke-RestMethod -Method POST -Uri "http://127.0.0.1:8787/assistant/conversations/start" -ContentType 'application/json' -Body $body -TimeoutSec 60
$r = Poll $s.conversation_id $s.message_id 'default' 120
$lat = [Math]::Round(((Get-Date) - $t).TotalSeconds, 2)
$txt = Extract-Text $r
$convDef = $s.conversation_id
$verdict = if ($r.status -eq 'COMPLETED' -and $txt -match 'PING') { 'PASS' } else { 'FAIL' }
Add-Result 'T3 default new-conv PING' $lat $r.status $txt $verdict

# T4 continue turn on default conversation
Start-Sleep 15
$t = Get-Date
$body = '{"assistantProfile":"default","content":"Reply with exactly the word ECHO and nothing else.","contextText":""}'
$s = Invoke-RestMethod -Method POST -Uri "http://127.0.0.1:8787/assistant/conversations/$convDef/messages" -ContentType 'application/json' -Body $body -TimeoutSec 60
$r = Poll $s.conversation_id $s.message_id 'default' 120
$lat = [Math]::Round(((Get-Date) - $t).TotalSeconds, 2)
$txt = Extract-Text $r
$verdict = if ($r.status -eq 'COMPLETED' -and $txt -match 'ECHO') { 'PASS' } else { 'FAIL' }
Add-Result 'T4 default continue ECHO' $lat $r.status $txt $verdict

# T5 hse roundtrip
Start-Sleep 15
$t = Get-Date
$body = '{"assistantProfile":"hse","content":"Reply with exactly the word PONG and nothing else.","contextText":""}'
$s = Invoke-RestMethod -Method POST -Uri "http://127.0.0.1:8787/assistant/conversations/start" -ContentType 'application/json' -Body $body -TimeoutSec 60
$r = Poll $s.conversation_id $s.message_id 'hse' 180
$lat = [Math]::Round(((Get-Date) - $t).TotalSeconds, 2)
$txt = Extract-Text $r
$verdict = if ($r.status -eq 'COMPLETED' -and $txt -match 'PONG') { 'PASS' } else { 'FAIL' }
Add-Result 'T5 hse new-conv PONG' $lat $r.status $txt $verdict

# T6 large body near cap
Start-Sleep 15
$t = Get-Date
$ctx = ('Context noise: margin = revenue - cost; ' * 190)  # ~7600 chars
$body = @{ assistantProfile='default'; content='Reply with exactly the word OK.'; contextText=$ctx } | ConvertTo-Json -Compress
$bodySize = [System.Text.Encoding]::UTF8.GetByteCount($body)
$s = Invoke-RestMethod -Method POST -Uri "http://127.0.0.1:8787/assistant/conversations/start" -ContentType 'application/json' -Body $body -TimeoutSec 60
$r = Poll $s.conversation_id $s.message_id 'default' 120
$lat = [Math]::Round(((Get-Date) - $t).TotalSeconds, 2)
$txt = Extract-Text $r
$verdict = if ($r.status -eq 'COMPLETED') { 'PASS' } else { 'FAIL' }
Add-Result "T6 large body ($bodySize B)" $lat $r.status $txt $verdict

# T7 oversized body - expect 413
$t = Get-Date
$huge = 'x' * 5242880
$body = @{ assistantProfile='default'; content='ignore'; contextText=$huge } | ConvertTo-Json -Compress
$code = 0; $msg = ''
try {
    Invoke-RestMethod -Method POST -Uri "http://127.0.0.1:8787/assistant/conversations/start" -ContentType 'application/json' -Body $body -TimeoutSec 30 | Out-Null
    $msg = 'unexpected success'
} catch {
    $code = [int]$_.Exception.Response.StatusCode
    $msg = $_.Exception.Message
}
$lat = [Math]::Round(((Get-Date) - $t).TotalSeconds, 2)
$verdict = if ($code -eq 413) { 'PASS' } else { 'FAIL' }
Add-Result 'T7 5MB body 413' $lat $code $msg $verdict

# T8 invalid profile
$t = Get-Date
$body = '{"assistantProfile":"nonexistent","content":"hi","contextText":""}'
$code = 0; $msg = ''
try {
    Invoke-RestMethod -Method POST -Uri "http://127.0.0.1:8787/assistant/conversations/start" -ContentType 'application/json' -Body $body -TimeoutSec 10 | Out-Null
} catch {
    $code = [int]$_.Exception.Response.StatusCode
    $msg = $_.Exception.Message
}
$lat = [Math]::Round(((Get-Date) - $t).TotalSeconds, 2)
$verdict = if ($code -eq 400) { 'PASS' } else { 'FAIL' }
Add-Result 'T8 bad profile 400' $lat $code $msg $verdict

# T9 capabilities
$t = Get-Date
$c = Invoke-RestMethod "http://127.0.0.1:8787/assistant/capabilities?assistantProfile=default" -TimeoutSec 10
$lat = [Math]::Round(((Get-Date) - $t).TotalSeconds, 2)
Add-Result 'T9 capabilities' $lat 200 (($c | ConvertTo-Json -Compress)) 'PASS'

# T10 hse continue turn (checks conversationMap routing stickiness)
Start-Sleep 15
$t = Get-Date
$convHse = $null
# We need the hse convId from T5 - grab from our previous call. Re-run if not set.
# (Simpler: just start a fresh hse conv and continue it here.)
$body = '{"assistantProfile":"hse","content":"Reply with exactly the word ALPHA and nothing else.","contextText":""}'
$s = Invoke-RestMethod -Method POST -Uri "http://127.0.0.1:8787/assistant/conversations/start" -ContentType 'application/json' -Body $body -TimeoutSec 60
$r1 = Poll $s.conversation_id $s.message_id 'hse' 180
$convHse = $s.conversation_id
Start-Sleep 15
$body = '{"assistantProfile":"hse","content":"Reply with exactly the word BETA and nothing else.","contextText":""}'
$s2 = Invoke-RestMethod -Method POST -Uri "http://127.0.0.1:8787/assistant/conversations/$convHse/messages" -ContentType 'application/json' -Body $body -TimeoutSec 60
$r2 = Poll $s2.conversation_id $s2.message_id 'hse' 180
$lat = [Math]::Round(((Get-Date) - $t).TotalSeconds, 2)
$txt1 = Extract-Text $r1
$txt2 = Extract-Text $r2
$verdict = if ($r1.status -eq 'COMPLETED' -and $r2.status -eq 'COMPLETED' -and $txt1 -match 'ALPHA' -and $txt2 -match 'BETA') { 'PASS' } else { 'FAIL' }
Add-Result 'T10 hse 2-turn ALPHA->BETA' $lat "$($r1.status)/$($r2.status)" "t1=$txt1 | t2=$txt2" $verdict

# Summary
Write-Host ""
Write-Host "=== SMOKE TEST SUMMARY ==="
$results | Format-Table -AutoSize Label, Latency, Status, Verdict, Detail
$pass = ($results | Where-Object Verdict -eq 'PASS').Count
$fail = ($results | Where-Object Verdict -eq 'FAIL').Count
Write-Host ""
Write-Host ("RESULT: {0}/{1} PASS" -f $pass, ($pass + $fail))
if ($fail -gt 0) { exit 1 }
