param($name, $exe, $list, $seconds = 22)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
(New-Object -ComObject Shell.Application).MinimizeAll(); Start-Sleep 1
$p = Start-Process $exe -ArgumentList $list -PassThru
$s = [Diagnostics.Stopwatch]::StartNew(); $n = 0
while ($s.Elapsed.TotalSeconds -lt $seconds) {
  Start-Sleep -Milliseconds 1100
  $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp = New-Object Drawing.Bitmap $b.Width, $b.Height
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen(0, 0, 0, 0, $bmp.Size)
  $bmp.Save("$pwd\probe\out\$name-$('{0:00}' -f $n).png"); $g.Dispose(); $bmp.Dispose(); $n++
}
try { $p.Kill() } catch {}
Get-Process msedge -ErrorAction 0 | Stop-Process -Force -ErrorAction 0
