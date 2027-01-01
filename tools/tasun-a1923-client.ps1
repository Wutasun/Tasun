# A19-23. Dot-sourcing only defines functions and a local path. No login, no HTTP.
$script:TasunA1923ClientPath = Join-Path $PSScriptRoot 'tasun-a1923-client.mjs'

function Initialize-TasunA1923Client {
    param([string]$IsolationConfirmation)
    $ErrorActionPreference = 'Stop'
    $step = 'ISOLATION'
    try {
        if ($IsolationConfirmation -cne 'STAGING A197 BASELINE DISABLED AND IDLE CONFIRMED') { throw 'STOP' }
        $step = 'GUARD'
        if ($global:TasunA1923Attempted -or $global:TasunA1923Prepared -or [string]::IsNullOrEmpty($env:LOCALAPPDATA) -or (Test-Path -LiteralPath (Join-Path $env:LOCALAPPDATA 'Tasun\A197\A19-23-candidate-mismatch-attempted'))) { throw 'STOP' }
        $step = 'SESSION'
        $s = $global:TasunA729Session
        if ($null -eq $s -or $s.Token -isnot [Security.SecureString] -or $s.ExpiresUtc -isnot [datetime] -or $s.ExpiresUtc.Kind -ne [DateTimeKind]::Utc) { throw 'STOP' }
        $step = 'TOOLS'
        $node = Get-Command node.exe -CommandType Application | Select-Object -First 1
        if ($null -eq $node -or -not (Test-Path -LiteralPath $script:TasunA1923ClientPath -PathType Leaf)) { throw 'STOP' }
        if ($env:NODE_OPTIONS -or $env:NODE_TLS_REJECT_UNAUTHORIZED -or $env:NODE_EXTRA_CA_CERTS) { throw 'STOP' }
        $v = & $node.Source --version 2>$null
        if ($LASTEXITCODE -ne 0 -or $v -cnotmatch '^v22\.(1[4-9]|[2-9][0-9]|[0-9]{3,})\.[0-9]+$') { throw 'STOP' }
        $step = 'WINDOW'
        $now = [datetime]::UtcNow
        $end = $now.AddMinutes(30)
        if ($end -gt $s.ExpiresUtc.AddMinutes(-2)) { $end = $s.ExpiresUtc.AddMinutes(-2) }
        if ($end -le $now.AddMinutes(20)) { throw 'STOP' }
        $global:TasunA1923Prepared = @{Start=$now.ToString('yyyy-MM-ddTHH:mm:ssZ');End=$end.ToString('yyyy-MM-ddTHH:mm:ssZ');Node=$node.Source;Client=$script:TasunA1923ClientPath}
        Write-Host 'A197 PREPARED: PASS'
        Write-Host 'TASUN_A197_PROJECTION_ADMIN=alex'
        Write-Host ('TASUN_A197_PROJECTION_NOT_BEFORE='+$global:TasunA1923Prepared.Start)
        Write-Host ('TASUN_A197_PROJECTION_EXPIRES_ON='+$global:TasunA1923Prepared.End)
        Write-Host 'TASUN_A197_PROJECTION_ENABLED=1'
        Write-Host 'NO HTTP REQUEST SENT; DO NOT ENABLE WITHOUT SEPARATE APPROVAL'
    } catch { Write-Host ('A197 PREPARE_STOP: '+$step) }
}

function Invoke-TasunA1923Client {
    param([string]$EnabledVersion,[string]$Confirmation)
    $ErrorActionPreference='Stop'
    $step='PREPARED'
    $ptr=[IntPtr]::Zero
    $oldEncoding=$OutputEncoding
    $oldConsoleEncoding=[Console]::OutputEncoding
    try {
        $w=$global:TasunA1923Prepared
        if ($null -eq $w -or $global:TasunA1923Attempted) { throw 'STOP' }
        $step='SETTINGS_EVIDENCE'
        if ($EnabledVersion -cnotmatch '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' -or $EnabledVersion -cin @('ad15b17c-a04b-4c01-8cea-06c89f669c37','e13c044a-6113-4579-b156-8f23a00dee0e')) { throw 'STOP' }
        if ($Confirmation -cne ('SEPARATELY APPROVED A197 STAGING 100% FOUR FLAGS D1 ACCESS IDLE '+$EnabledVersion+' '+$w.Start+' '+$w.End)) { throw 'STOP' }
        $step='SESSION_WINDOW'
        $s=$global:TasunA729Session
        if ($null -eq $s -or $s.Token -isnot [Security.SecureString] -or $s.ExpiresUtc -isnot [datetime] -or $s.ExpiresUtc.Kind -ne [DateTimeKind]::Utc) { throw 'STOP' }
        $start=[DateTimeOffset]::ParseExact($w.Start,'yyyy-MM-ddTHH:mm:ssZ',[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::AssumeUniversal).UtcDateTime
        $end=[DateTimeOffset]::ParseExact($w.End,'yyyy-MM-ddTHH:mm:ssZ',[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::AssumeUniversal).UtcDateTime
        $now=[datetime]::UtcNow
        if ($end -le $start -or ($end-$start).TotalMinutes -gt 30 -or $now -lt $start -or $now -ge $end.AddMinutes(-10) -or $s.ExpiresUtc -lt $end.AddMinutes(2)) { throw 'STOP' }
        $step='LOCAL_ENV'
        if ($env:NODE_OPTIONS -or $env:NODE_TLS_REJECT_UNAUTHORIZED -or $env:NODE_EXTRA_CA_CERTS) { throw 'STOP' }
        $step='TOKEN_FORMAT'
        $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s.Token)
        $token=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
        if ($token.Length -gt 8192 -or $token -cnotmatch '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$') { throw 'STOP' }
        $inputJson=@{token=$token;expires=$s.ExpiresUtc.ToString('yyyy-MM-ddTHH:mm:ssZ');version=$EnabledVersion;start=$w.Start;end=$w.End;confirmation=$Confirmation}|ConvertTo-Json -Compress
        $OutputEncoding=New-Object System.Text.UTF8Encoding($false)
        [Console]::OutputEncoding=$OutputEncoding
        $step='TRANSPORT'
        $global:TasunA1923Attempted=$true
        Write-Host 'A197 LOCAL ATTEMPT MARKED: TRUE'
        # Token passes only via stdin to the integrity-verified client, never argv or environment.
        $out=$inputJson | & $w.Node $w.Client --run 2>$null
        $code=$LASTEXITCODE
        if (@($out).Count -ne 1 -or ([string]$out).Length -gt 1048576) { throw 'STOP' }
        # Trusted pinned Node client constructs a new report exclusively from validated allowlisted data.
        Write-Host ([string]$out)
        if ($code -ne 0) { throw 'STOP' }
    } catch { Write-Host ('A197 CLIENT_STOP: '+$step);Write-Host 'DO NOT RETRY' }
    finally {
        if ($ptr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
        [Console]::OutputEncoding=$oldConsoleEncoding
        $OutputEncoding=$oldEncoding
        Remove-Variable token,inputJson -ErrorAction SilentlyContinue
        Write-Host 'DISABLE A197 DIAGNOSTIC NOW'
    }
}
