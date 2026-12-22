param($name,$exe,$list,$seconds=26)
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
$p=Start-Process $exe -ArgumentList $list -PassThru
$s=[Diagnostics.Stopwatch]::StartNew(); $n=0
while ($s.Elapsed.TotalSeconds -lt $seconds) {
  $b=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp=New-Object Drawing.Bitmap $b.Width,$b.Height
  $g=[Drawing.Graphics]::FromImage($bmp); try { $g.CopyFromScreen(0,0,0,0,$bmp.Size) } catch { "$_" }
  $bmp.Save("$pwd\probe\out\$name-$('{0:00}' -f $n).png"); $g.Dispose();$bmp.Dispose(); $n++; Start-Sleep -Milliseconds 1200
}
try { $p.Kill() } catch {}
Get-Process powershell,conhost -EA 0 | ? { $_.MainWindowTitle } | % { "$($_.Name) $($_.MainWindowTitle)" }
