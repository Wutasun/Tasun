# A19-30 operator wrapper. No execution on dot-source, no credentials in argv/env/files.
function Invoke-TasunA1930 {
 param([Parameter(Mandatory=$true)][string]$PlanPath,[Parameter(Mandatory=$true)][string]$NodePath,[Parameter(Mandatory=$true)][string]$Confirmation)
 $ErrorActionPreference='Stop'
 $p=[IntPtr]::Zero;$secure=$null;$token=$null;$json=$null;$old=$OutputEncoding
 try {
  if($Confirmation -cne 'OWNER SEPARATELY APPROVED A1930 ONE READ AND VERIFIED LOCAL HASHES'){throw 'STOP'}
  if(-not [IO.Path]::IsPathRooted($NodePath) -or -not (Test-Path -LiteralPath $NodePath -PathType Leaf)){throw 'STOP'}
  if($env:NODE_OPTIONS -or $env:NODE_TLS_REJECT_UNAUTHORIZED -or $env:NODE_EXTRA_CA_CERTS -or $env:NODE_USE_ENV_PROXY -or $env:NODE_DEBUG -or $env:SSLKEYLOGFILE){throw 'STOP'}
  $v=& $NodePath --version 2>$null
  if($LASTEXITCODE -ne 0 -or $v -cnotmatch '^v22\.(1[4-9]|[2-9][0-9]|[0-9]{3,})\.[0-9]+$'){throw 'STOP'}
  $cli=Join-Path $PSScriptRoot 'a1930-cli.mjs'
  $plan=Get-Content -LiteralPath $PlanPath -Raw -Encoding UTF8
  if($plan.Length -gt 16384){throw 'STOP'}
  $OutputEncoding=New-Object System.Text.UTF8Encoding($false)
  $check=$plan | & $NodePath $cli --check 2>$null
  if($LASTEXITCODE -ne 0 -or @($check).Count -ne 1 -or $check -cne 'A1930_PREFLIGHT_PASS_NO_HTTP'){throw 'STOP'}
  Write-Host 'A1930_PREFLIGHT_PASS_NO_HTTP'
  $secure=Read-Host 'D1 Read token (hidden, never paste into chat)' -AsSecureString
  $p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  $token=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($p)
  if($token -cnotmatch '^[A-Za-z0-9_-]{1,512}$'){throw 'STOP'}
  $json=@{plan=($plan|ConvertFrom-Json);token=$token}|ConvertTo-Json -Depth 12 -Compress
  $out=$json | & $NodePath $cli --run 2>$null
  $code=$LASTEXITCODE
  if(@($out).Count -ne 1 -or ([string]$out).Length -gt 1048576){throw 'STOP'}
  # Only integrity-verified CLI constructs the bounded aggregate output.
  Write-Host ([string]$out)
  if($code -ne 0){throw 'STOP'}
 } catch {Write-Host 'A1930_STOP_DO_NOT_RETRY'}
 finally {
  if($p -ne [IntPtr]::Zero){[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p)}
  if($null -ne $secure){$secure.Dispose()}
  Remove-Variable token,json,secure -ErrorAction SilentlyContinue
  $OutputEncoding=$old
  Write-Host 'REVOKE TEMPORARY TOKEN IF CREATED; KEEP ATTEMPT MARKER'
 }
}
