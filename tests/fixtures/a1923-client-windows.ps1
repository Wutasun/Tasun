# Actual Windows PowerShell offline boundary test. Never sets a real token or invokes live transport.
$ErrorActionPreference='Stop'
$root=Join-Path $env:RUNNER_TEMP ('a1923-'+[guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $root | Out-Null
$env:LOCALAPPDATA=$root
Copy-Item tools/tasun-a1923-client.ps1 $root
Copy-Item tools/tasun-a1923-client.mjs $root
. (Join-Path $root 'tasun-a1923-client.ps1')
$global:TasunA734Attempted=$true
$global:TasunA732Attempted=$true
$global:TasunA729Session=@{Token=(ConvertTo-SecureString 'fictional.fixture.only' -AsPlainText -Force);ExpiresUtc=[datetime]::UtcNow.AddHours(2)}
$out=Initialize-TasunA1923Client -IsolationConfirmation 'STAGING A197 BASELINE DISABLED AND IDLE CONFIRMED' 6>&1 | Out-String
if ($out -notmatch 'A197 PREPARED: PASS' -or $out -notmatch 'NO HTTP REQUEST SENT') {throw 'PREPARE_FAILED'}
$out=Invoke-TasunA1923Client -EnabledVersion '12345678-1234-4234-8234-123456789abc' -Confirmation YES 6>&1 | Out-String
if ($out -notmatch 'A197 CLIENT_STOP: SETTINGS_EVIDENCE' -or $global:TasunA1923Attempted) {throw 'ATTESTATION_FAILED'}
# Test true persistent marker using the REAL CLI: pre-existing file means no request.
$dir=Join-Path $root 'Tasun\A197'
New-Item -ItemType Directory -Path $dir -Force | Out-Null
New-Item -ItemType File -Path (Join-Path $dir 'A19-23-candidate-mismatch-attempted') | Out-Null
$w=$global:TasunA1923Prepared
$v='12345678-1234-4234-8234-123456789abc'
$confirm='SEPARATELY APPROVED A197 STAGING 100% FOUR FLAGS D1 ACCESS IDLE '+$v+' '+$w.Start+' '+$w.End
$originalConsole=[Console]::OutputEncoding.CodePage
$originalOutput=$OutputEncoding.CodePage
$out=Invoke-TasunA1923Client -EnabledVersion $v -Confirmation $confirm 6>&1 | Out-String
if ($out -notmatch 'ALREADY_ATTEMPTED' -or $out -match 'fictional|fixture\.only' -or -not $global:TasunA1923Attempted) {throw 'PERSISTENT_GUARD_FAILED'}
if ([Console]::OutputEncoding.CodePage -ne $originalConsole -or $OutputEncoding.CodePage -ne $originalOutput) {throw 'ENCODING_RESTORE_FAILED'}
# Test the same UTF-8 native stdout path using public fictional characters, no network.
$oldConsole=[Console]::OutputEncoding
$oldOutput=$OutputEncoding
try {
    $OutputEncoding=New-Object System.Text.UTF8Encoding($false)
    [Console]::OutputEncoding=$OutputEncoding
    $unicode=& node.exe -e "console.log(String.fromCodePoint(0x5099,0x8a3b))"
    if ($unicode -cne ([string][char]0x5099+[string][char]0x8a3b)) {throw 'UTF8_NATIVE_OUTPUT_FAILED'}
} finally { [Console]::OutputEncoding=$oldConsole; $OutputEncoding=$oldOutput }
if (-not ($global:TasunA734Attempted -and $global:TasunA732Attempted)) {throw 'HISTORICAL_GUARD_CHANGED'}
Write-Host 'PASS Windows PowerShell preparation, stdin-only, persistent guard, historical guards unchanged; no HTTP'

# Expected failure of child CLI already asserted above; CI must not inherit its exit code.
exit 0
