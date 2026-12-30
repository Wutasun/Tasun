# A-7-37 isolated client only. Dot-sourcing defines functions; it never sends a request.
# Live invocation requires a separately approved A-7-37 operation.
function Initialize-TasunA737Client {
    param([string]$IsolationConfirmation)
    $ErrorActionPreference = 'Stop'
    $step = 'ISOLATION'
    try {
        if ($IsolationConfirmation -cne 'STAGING BASELINE DISABLED AND IDLE CONFIRMED') { throw 'STOP' }
        $step = 'SESSION'
        $s = $global:TasunA729Session
        if ($global:TasunA737Attempted -or $null -eq $s -or $s.Token -isnot [Security.SecureString] -or $s.ExpiresUtc -isnot [datetime]) { throw 'STOP' }
        $step = 'TOOLS'
        $p = Get-Command python.exe -CommandType Application | Select-Object -First 1
        $c = Get-Command curl.exe -CommandType Application | Select-Object -First 1
        $null = & $c.Source -q --version 2>$null
        if ($LASTEXITCODE -ne 0) { throw 'STOP' }
        $step = 'LOCAL_STDIN'
        $test = "TASUN_A733_FIXTURE" | & $p.Source -I -c "import sys; print('PASS' if sys.stdin.buffer.read().decode('utf-8-sig').strip() == 'TASUN_A733_FIXTURE' else 'FAIL')" 2>$null
        if ($LASTEXITCODE -ne 0 -or $test -cne 'PASS') { throw 'STOP' }
        $step = 'WINDOW'
        $now = [datetime]::UtcNow
        $start = $now.AddMinutes(-1)
        $end = $now.AddMinutes(59)
        $limit = $s.ExpiresUtc.AddMinutes(-2)
        if ($end -gt $limit) { $end = $limit }
        if ($end -le $now.AddMinutes(20)) { throw 'STOP' }
        $global:TasunA737Prepared = @{
            Start = $start.ToString('yyyy-MM-ddTHH:mm:ssZ')
            End = $end.ToString('yyyy-MM-ddTHH:mm:ssZ')
            Baseline = 'e09af94c-e769-4725-a973-65092ff53913'
            PythonPath = $p.Source
            CurlPath = $c.Source
        }
        Write-Host 'PREPARED: PASS'
        Write-Host ('TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ADMIN=alex')
        Write-Host ('TASUN_OFFICIAL_DATASET_DIAGNOSTIC_NOT_BEFORE=' + $global:TasunA737Prepared.Start)
        Write-Host ('TASUN_OFFICIAL_DATASET_DIAGNOSTIC_EXPIRES_ON=' + $global:TasunA737Prepared.End)
        Write-Host 'TASUN_OFFICIAL_DATASET_DIAGNOSTIC_ENABLED=1'
        Write-Host 'NO HTTP REQUEST SENT'
        Write-Host 'DO NOT INVOKE UNTIL SETTINGS AND NEW VERSION ARE CONFIRMED'
    } catch {
        Write-Host ('PREPARE_STOP: ' + $step)
        Write-Host 'DO NOT ENABLE DIAGNOSTIC'
    }
}

function Invoke-TasunA737Client {
    param([string]$EnabledVersion, [string]$Confirmation)
    $ErrorActionPreference = 'Stop'
    $step = 'PREPARED'
    $ptr = [IntPtr]::Zero
    $oldEncoding = $OutputEncoding
    try {
        $w = $global:TasunA737Prepared
        if ($null -eq $w -or $global:TasunA737Attempted) { throw 'STOP' }
        $step = 'SETTINGS_EVIDENCE'
        if ($EnabledVersion -cnotmatch '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' -or $EnabledVersion -ceq $w.Baseline) { throw 'STOP' }
        # Attestation, NOT independent Cloudflare configuration verification.
        $expected = 'CONFIRMED STAGING 100% FOUR FLAGS D1 ACCESS IDLE ' + $EnabledVersion + ' ' + $w.Start + ' ' + $w.End
        if ($Confirmation -cne $expected) { throw 'STOP' }
        $step = 'SESSION_WINDOW'
        $s = $global:TasunA729Session
        if ($null -eq $s -or $s.Token -isnot [Security.SecureString] -or $s.ExpiresUtc -isnot [datetime]) { throw 'STOP' }
        $start = [DateTimeOffset]::ParseExact($w.Start,'yyyy-MM-ddTHH:mm:ssZ',[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::AssumeUniversal).UtcDateTime
        $end = [DateTimeOffset]::ParseExact($w.End,'yyyy-MM-ddTHH:mm:ssZ',[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::AssumeUniversal).UtcDateTime
        $now = [datetime]::UtcNow
        if ($end -le $start -or ($end-$start).TotalMinutes -gt 60 -or $now -lt $start -or $now -ge $end.AddMinutes(-10) -or $s.ExpiresUtc -lt $end.AddMinutes(2)) { throw 'STOP' }
        $step = 'TOKEN_FORMAT'
        $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s.Token)
        $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
        if ($token -cnotmatch '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$') { throw 'STOP' }

        $py = @'
import sys, subprocess, json
stage = 'STDIN'
try:
    config = sys.stdin.buffer.read().decode('utf-8-sig').encode('ascii')
    stage = 'CURL'
    reply = subprocess.run([sys.argv[1], '-q', '--http1.1',
        '--noproxy', 'tasun-worker-staging.wutasun.workers.dev',
        '--proto', '=https', '--retry', '0', '-sS', '--include',
        '--max-time', '30', '--write-out', '\n%{http_code}', '--config', '-'],
        input=config, capture_output=True, timeout=35)
    stage = 'HTTP_STATUS'
    data, _, code = reply.stdout.rpartition(b'\n')
    if len(code) == 3 and code.isdigit():
        status = int(code)
        print('HTTP_STATUS:', status, flush=True)
    else:
        status = 0
        print('HTTP_STATUS: UNKNOWN', flush=True)
    if reply.returncode != 0:
        stage = 'CURL_EXIT'
        print('CURL_EXIT:', reply.returncode, flush=True)
        raise ValueError()
    stage = 'HTTP_HEADERS'
    while True:
        head, sep, body = data.partition(b'\r\n\r\n')
        if not sep: raise ValueError()
        actual = int(head.splitlines()[0].split()[1])
        if 100 <= actual < 200:
            data = body
            continue
        if actual != status: raise ValueError()
        break
    cache = [v.strip().lower() for h in head.decode('iso-8859-1').splitlines()[1:]
             if h.lower().startswith('cache-control:') for v in h.split(':',1)[1].split(',')]
    if 'no-store' not in cache: raise ValueError()
    stage = 'JSON'
    if len(body) > 65536: raise ValueError()
    r = json.loads(body)
    stage = 'SERVER_REJECTION'
    errors = {'BAD_INPUT','DIAGNOSTIC_DISABLED','DIAGNOSTIC_UNAVAILABLE','AUTHORITY_UNCONFIRMED','AUTHORITY_CHANGED','SNAPSHOT_CHANGED','FORBIDDEN','METHOD'}
    if r.get('error') in errors:
        print('ERROR_CODE:', r['error'], flush=True)
        raise ValueError()
    stage = 'SUMMARY'
    if status not in (200,409) or r.get('readOnly') is not True or r.get('snapshotsEqual') is not True or r.get('scope') != 'STAGING_CLOUD_SNAPSHOT_ONLY':
        raise ValueError()
    counts = ['documents','activeDocuments','deletedDocuments','optionRows','activeOptionRows','optionRecords','deletedOptionRecords','stages','deletedStages','legacyFalseStages','projectedDocuments','projectedOptionRows']
    anomalies = ['invalidRows','duplicateUid','identityMismatch','invalidVersion','invalidDeleted','invalidItem','duplicateItem','invalidStage','duplicateStageUid','invalidStageVersion','invalidOption','projectionLoss']
    for group, keys in [('counts',counts),('anomalies',anomalies)]:
        for key in keys:
            value = r[group][key]
            if type(value) is not int or value < 0 or value > 9007199254740991: raise ValueError()
    total = sum(r['anomalies'][k] for k in anomalies)
    if (status == 200) != (r.get('ok') is True and total == 0): raise ValueError()
    print('READ_ONLY: TRUE')
    print('SNAPSHOTS_EQUAL: TRUE')
    print('CACHE_CONTROL: NO-STORE')
    for key in counts: print(key + ':', r['counts'][key])
    for key in anomalies: print(key + ':', r['anomalies'][key])
    print('TOTAL_ANOMALIES:', total)
    print('DATASET CHECK: PASS' if status == 200 and r['counts']['activeDocuments'] > 0 else 'DATASET CHECK: REVIEW')
except Exception:
    print('PYTHON_STOP_STAGE:', stage, flush=True)
    sys.exit(1)
'@
        $step = 'CLIENT_ARGUMENT'
        # Base64 is public code only, never the token or config.
        $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($py))
        $argument = "import base64;exec(base64.b64decode('$encoded'))"
        $cfg = @(
            'url = "https://tasun-worker-staging.wutasun.workers.dev/api/tasun/official-documents/dataset-readonly"'
            'request = "POST"'
            'header = "Origin: https://tasun-auth-roster-preview.tasun-g3-pr104-preview.pages.dev"'
            ('header = "Authorization: Bearer ' + $token + '"')
            'header = "Content-Length:"'
            'header = "Transfer-Encoding:"'
        ) -join [Environment]::NewLine
        $OutputEncoding = [Text.ASCIIEncoding]::new()
        $step = 'TRANSPORT'
        $global:TasunA737Attempted = $true
        Write-Host 'ATTEMPT_MARKED: TRUE'
        $output = $cfg | & $w.PythonPath -I -c $argument $w.CurlPath 2>$null
        $exitCode = $LASTEXITCODE
        # Python emits only fixed codes and validated aggregate integers.
        $output | ForEach-Object { Write-Host $_ }
        if ($exitCode -ne 0) { throw 'STOP' }
    } catch {
        Write-Host ('CLIENT_STOP_STAGE: ' + $step)
        Write-Host 'DO NOT RETRY'
    } finally {
        if ($ptr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
        $OutputEncoding = $oldEncoding
        Remove-Variable token,cfg -ErrorAction SilentlyContinue
        Write-Host 'DISABLE DIAGNOSTIC NOW'
    }
}
