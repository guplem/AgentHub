$u='https://github.com/guplem/AgentHub/releases/latest/download/agenthub-windows-x64.exe'
[Net.ServicePointManager]::SecurityProtocol='Tls12'
$t=[IO.File]::ReadAllText("$pwd\install\install.ps1").Replace("`n  Start-Install`n}", "`n  Open-Screen; Start-Step 'downloading'; Save-File `$asset `"`$env:TEMP\ours.exe`"`n}")
foreach ($i in 1..3) {
  $s=[Diagnostics.Stopwatch]::StartNew(); curl.exe -fsSL -o $env:TEMP\a.exe $u; $a=$s.Elapsed.TotalSeconds
  $s.Restart(); (New-Object Net.WebClient).DownloadFile($u,"$env:TEMP\b.exe"); $b=$s.Elapsed.TotalSeconds
  $s.Restart(); & { $ProgressPreference='SilentlyContinue'; iwr -UseBasicParsing $u -OutFile $env:TEMP\c.exe }; $c=$s.Elapsed.TotalSeconds
  $s.Restart(); iex $t; $o=$s.Elapsed.TotalSeconds
  Add-Content probe\time.txt ("curl {0:N2}  WebClient {1:N2}  iwr-silent {2:N2}  ours {3:N2} s  size {4}" -f $a,$b,$c,$o,(gi $env:TEMP\ours.exe).Length)
}
$s=[Diagnostics.Stopwatch]::StartNew(); iwr -UseBasicParsing $u -OutFile $env:TEMP\c.exe; Add-Content probe\time.txt ("iwr with its own bar {0:N2} s" -f $s.Elapsed.TotalSeconds)
