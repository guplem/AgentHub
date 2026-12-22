# What a person's session looks like before and after
function State { "eap=$ErrorActionPreference pp=$ProgressPreference cp=$([Console]::OutputEncoding.CodePage) in=$([Console]::InputEncoding.CodePage) cur=$([Console]::CursorVisible) title=$([Console]::Title) lang=$env:AGENTHUB_LANG tls=$([Net.ServicePointManager]::SecurityProtocol) fn=$((ls function:).Count) var=$((ls variable:).Count) vt=$($Host.UI.SupportsVirtualTerminal)" }
$x=0; $r=State; $r=State; Add-Content probe\state.txt "before $r"
$x=iex ([IO.File]::ReadAllText("$pwd\install\install.ps1"))
$r=State; Add-Content probe\state.txt "after  $r out=[$x]"
