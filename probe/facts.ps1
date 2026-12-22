"PS $($PSVersionTable.PSVersion) os $([Environment]::OSVersion.Version) VT=$($Host.UI.SupportsVirtualTerminal) cp=$([Console]::OutputEncoding.CodePage)"
Add-Type -AssemblyName PresentationCore
foreach ($f in 'consola.ttf','lucon.ttf','CascadiaMono.ttf','CascadiaCode.ttf') {
  $p="C:\Windows\Fonts\$f"; if (-not (Test-Path $p)) { "$f missing"; continue }
  $g=New-Object Windows.Media.GlyphTypeface ([Uri]"file:///$p")
  "$f " + ((0x2022,0xB7,0x221A,0x25A0,0x2584,0x2580,0x2588,0x2713 | % { '{0:X}={1}' -f $_, $g.CharacterToGlyphMap.ContainsKey($_) }) -join ' ')
}
"wt: $((Get-Command wt.exe -ErrorAction SilentlyContinue).Source)"
