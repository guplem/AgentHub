$dir = 'C:\probe'; New-Item -ItemType Directory $dir | Out-Null
icacls $dir /grant 'Everyone:(OI)(CI)F' | Out-Null
$bun = (Get-Command bun).Source; Copy-Item $bun "$dir\bun.exe"; Copy-Item scripts\probe-listen.ts $dir
whoami; whoami /groups | findstr Label; query session; Get-Process explorer -IncludeUserName -ErrorAction SilentlyContinue | Format-Table Id, SessionId, UserName, StartTime
$pw = 'Pr0be-' + [guid]::NewGuid().ToString('N').Substring(0, 12)
net user second $pw /add | Out-Null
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
foreach ($pair in @('same low', 'low same', 'same user', 'user same', 'same desk', 'desk same', 'low low', 'same same')) {
  $port++; $first, $second = $pair -split ' '; $out = "$dir\$port.txt"
  Start-Kind $first $port $out; Start-Sleep 4; Start-Kind $second $port $out; Start-Sleep 4
  $answer = 1..4 | ForEach-Object { try { (Invoke-WebRequest "http://127.0.0.1:$port/" -UseBasicParsing -TimeoutSec 3).Content } catch { 'none' } }
  "LISTEN $pair => $((Get-Content $out) -join ' / ') ; answers $($answer -join ',') ; listeners $((Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Measure-Object).Count)"
}
