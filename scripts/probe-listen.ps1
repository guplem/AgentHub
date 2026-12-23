$dir = 'C:\probe'; New-Item -ItemType Directory $dir | Out-Null
icacls $dir /grant 'Everyone:(OI)(CI)F' | Out-Null
$bun = (Get-Command bun).Source; Copy-Item $bun "$dir\bun.exe"; Copy-Item scripts\probe-listen.ts $dir
whoami; whoami /groups | findstr Label; query session; Get-Process explorer -IncludeUserName -ErrorAction SilentlyContinue | Format-Table Id, SessionId, UserName, StartTime
$pw = 'Pr0-' + [guid]::NewGuid().ToString('N').Substring(0, 9)
net user second $pw /add
$cred = New-Object pscredential('second', (ConvertTo-SecureString $pw -AsPlainText -Force))
function Start-Kind($kind, $port, $out) {
  $a = "$dir\probe-listen.ts $kind $port $out"
  switch ($kind) {
    'same' { Start-Process "$dir\bun.exe" $a -WindowStyle Hidden }
    'low' { runas /trustlevel:0x20000 "$dir\bun.exe $a" }
    'user' { Start-Process "$dir\bun.exe" $a -Credential $cred -WorkingDirectory $dir }
    'desk' { schtasks /create /f /tn desk$port /tr "$dir\bun.exe $a" /sc once /st 00:00 /it /rl limited | Out-Null; schtasks /run /tn desk$port }
  }
}
$port = 8200
foreach ($pair in @('same user', 'user same', 'same desk', 'desk same')) {
  $port++; $first, $second = $pair -split ' '; $out = "$dir\$port.txt"
  Start-Kind $first $port $out; Start-Sleep 4; Start-Kind $second $port $out; Start-Sleep 4
  $answer = 1..4 | ForEach-Object { try { (Invoke-WebRequest "http://127.0.0.1:$port/" -UseBasicParsing -TimeoutSec 3).Content } catch { 'none' } }
  "LISTEN $pair => $((Get-Content $out) -join ' / ') ; answers $($answer -join ',') ; listeners $((Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Measure-Object).Count)"
}

# The real case: an Agent Hub in a moved home runs, and the desktop starts another one as at sign-in.
bun scripts/build.ts --target windows-x64 --version 999.0.1 --outdir $dir\rel
$exe = "$env:LOCALAPPDATA\Programs\AgentHub\agenthub.exe"
New-Item -ItemType Directory (Split-Path $exe) -Force | Out-Null; Copy-Item $dir\rel\agenthub-windows-x64.exe $exe
$usual = $env:APPDATA
function Show($step) {
  "== $step"
  Get-NetTCPConnection -LocalPort 7460 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { "HOLDS 7460: $($_.OwningProcess) on $($_.LocalAddress) since $($_.CreationTime)" }
  Get-CimInstance Win32_Process -Filter "Name='agenthub.exe'" | ForEach-Object { "PROC $($_.ProcessId) parent $($_.ParentProcessId) $($_.CommandLine)" }
  try { "ANSWER $((Invoke-WebRequest http://127.0.0.1:7460/api/desktop/status -UseBasicParsing -TimeoutSec 3).Content)" } catch { "ANSWER $_" }
}
foreach ($way in @('explorer', 'desk', 'plain')) {
  $env:APPDATA = "$dir\moved-$way"; New-Item -ItemType Directory $env:APPDATA | Out-Null; $env:AGENTHUB_TRAY = '0'
  & $exe service install; Start-Sleep 3
  $value = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run').AgentHub
  "RUN VALUE $value"; Show "$way first"
  $env:APPDATA = $usual
  Set-Content "$dir\go.cmd" "start `"`" $value"
  switch ($way) {
    'explorer' { explorer.exe "$dir\go.cmd" }
    'desk' { schtasks /create /f /tn hub /tr "$dir\go.cmd" /sc once /st 00:00 /it | Out-Null; schtasks /run /tn hub }
    'plain' { cmd /c "$dir\go.cmd" }
  }
  Start-Sleep 8; Show "$way second"
  "USUAL LOG"; Get-Content "$usual\AgentHub\logs\agenthub.log" -ErrorAction SilentlyContinue
  & $exe status
  Get-Process agenthub, conhost -ErrorAction SilentlyContinue | Where-Object { $_.Name -eq 'agenthub' } | Stop-Process -Force
  Start-Sleep 2; Remove-Item "$usual\AgentHub" -Recurse -Force -ErrorAction SilentlyContinue
}
