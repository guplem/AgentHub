# The Agent Hub icon in the Windows tray. src/server/platform/tray/tray.ts runs this script and owns
# every decision: the file in AGENTHUB_LINE_FILE holds the newest JSON view (background, badge,
# tooltip, canOpen, portAction, labels). Each menu choice writes one output line: open, restart,
# port or quit. The first output line names the language of Windows. When the view file goes away,
# or the supervisor ends, the icon goes away.
# Adapted from Eva's tray.ps1 (MIT). Keep its lessons: the view comes through a file, because
# Windows PowerShell never reads a line from the input pipe that Bun gives it; the icon is hidden
# and disposed at the end, or a ghost icon stays until the mouse passes over it.
$ErrorActionPreference = 'Stop'
# A progress record would reach the error output, where Agent Hub reads only real errors.
$ProgressPreference = 'SilentlyContinue'
# AGENTHUB_TRAY_TRACE=1 writes each step to the error output, for a test that cannot see the screen.
function Write-Trace($text) {
  if ($env:AGENTHUB_TRAY_TRACE -eq '1') { [Console]::Error.WriteLine("trace: $text") }
}
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
# An error in a menu or timer handler would open a dialog that nobody sees, and the icon would hang.
[System.Windows.Forms.Application]::SetUnhandledExceptionMode([System.Windows.Forms.UnhandledExceptionMode]::ThrowException)
Write-Trace 'loaded'

function Send-Line($line) {
  [Console]::Out.WriteLine($line)
  [Console]::Out.Flush()
}

Send-Line ('lang:' + [System.Globalization.CultureInfo]::CurrentUICulture.TwoLetterISOLanguageName)

# A rounded square, as in assets/icon/icon.svg, on a 32-pixel icon.
function New-RoundedPath($x, $y, $width, $height, $radius) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $radius * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $width - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $width - $d, $y + $height - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $height - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

# The app icon's shapes at 32 pixels: the square, the white speech bubble with its tail, and the
# three dots in the colour of the square. The badge is a dot with a white ring at the corner.
function New-StateIcon($background, $badge, $alert) {
  $size = 32
  $bitmap = New-Object System.Drawing.Bitmap($size, $size)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $colour = [System.Drawing.ColorTranslator]::FromHtml($background)
  $fill = New-Object System.Drawing.SolidBrush($colour)
  $square = New-RoundedPath 0 0 32 32 7
  $graphics.FillPath($fill, $square)
  $white = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
  $bubble = New-RoundedPath 5 6 22 16 5
  $graphics.FillPath($white, $bubble)
  $tail = [System.Drawing.PointF[]]@(
    (New-Object System.Drawing.PointF(15.6, 21.5)),
    (New-Object System.Drawing.PointF(10.5, 26.2)),
    (New-Object System.Drawing.PointF(10.0, 21.5)))
  $graphics.FillPolygon($white, $tail)
  if ($alert) {
    # A problem: an exclamation mark in the bubble, so it shows without colour too.
    $graphics.FillRectangle($fill, [single]14.5, [single]8, [single]3, [single]7.5)
    $graphics.FillEllipse($fill, [single]14.5, [single]16.5, [single]3, [single]3)
  } else {
    foreach ($x in @(11, 16, 21)) { $graphics.FillEllipse($fill, [single]($x - 2), [single]11.75, [single]4, [single]4) }
  }
  if ($badge) {
    $graphics.FillEllipse($white, [single]17, [single]17, [single]15, [single]15)
    $dot = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($badge))
    $graphics.FillEllipse($dot, [single]19, [single]19, [single]11, [single]11)
    $dot.Dispose()
  }
  $graphics.Dispose()
  $fill.Dispose()
  $white.Dispose()
  $square.Dispose()
  $bubble.Dispose()
  $icon = [System.Drawing.Icon]::FromHandle($bitmap.GetHicon())
  $bitmap.Dispose()
  return $icon
}

$notifyIcon = New-Object System.Windows.Forms.NotifyIcon
$menu = New-Object System.Windows.Forms.ContextMenuStrip
$openItem = $menu.Items.Add('Open Agent Hub')
$openItem.Font = New-Object System.Drawing.Font($openItem.Font, [System.Drawing.FontStyle]::Bold)
$openItem.add_Click({ Send-Line 'open' })
$portItem = $menu.Items.Add('Use another port')
$portItem.add_Click({ Send-Line 'port' })
$portItem.Visible = $false
$restartItem = $menu.Items.Add('Restart')
$restartItem.add_Click({ Send-Line 'restart' })
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$quitItem = $menu.Items.Add('Quit')
$quitItem.add_Click({ Send-Line 'quit' })
$notifyIcon.ContextMenuStrip = $menu
# The default action: a left click opens Agent Hub, as many tray apps do, or offers another address
# when the port is taken. A double click also opens it, once.
$notifyIcon.add_MouseClick({
  param($sender, $click)
  if ($click.Button -ne [System.Windows.Forms.MouseButtons]::Left) { return }
  if ($openItem.Enabled) { Send-Line 'open' } elseif ($portItem.Visible) { Send-Line 'port' }
})

$icons = @{}
function Show-View($view) {
  $key = "$($view.background)|$($view.badge)|$($view.alert)"
  if (-not $icons.ContainsKey($key)) { $icons[$key] = New-StateIcon ([string]$view.background) ([string]$view.badge) ([bool]$view.alert) }
  # Each change of a visible icon is a call to the taskbar, which can wait for seconds when the
  # taskbar is busy. So only a real change makes one.
  if (-not [object]::ReferenceEquals($notifyIcon.Icon, $icons[$key])) { $notifyIcon.Icon = $icons[$key] }
  $tooltip = [string]$view.tooltip
  if ($notifyIcon.Text -ne $tooltip) { $notifyIcon.Text = $tooltip }
  $openItem.Text = [string]$view.labels.open
  $restartItem.Text = [string]$view.labels.restart
  $portItem.Text = [string]$view.labels.usePort
  $quitItem.Text = [string]$view.labels.quit
  $openItem.Enabled = [bool]$view.canOpen
  $portItem.Visible = [bool]$view.portAction
  if (-not $notifyIcon.Visible) { $notifyIcon.Visible = $true }
}

$viewFile = $env:AGENTHUB_LINE_FILE
# The tray ends with the supervisor, also after a hard stop that leaves the view file behind.
$parent = $null
try { $parent = [System.Diagnostics.Process]::GetProcessById([int]$env:AGENTHUB_LINE_PARENT) } catch { }
$script:lastText = ''
$script:seenFile = $false
$script:missingTicks = 0

function Stop-Tray($reason) {
  Write-Trace $reason
  $timer.Stop()
  [System.Windows.Forms.Application]::Exit()
}

# WinForms needs this thread for its message loop, so a timer reads the file between messages.
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 200
$timer.add_Tick({
  if ($null -eq $parent -or $parent.HasExited) { Stop-Tray 'parent ended'; return }
  if (-not [System.IO.File]::Exists($viewFile)) {
    # Agent Hub removes the file to close the icon. Before the first view, there is no file yet.
    # While it replaces the file, Windows can hide it for a moment, so only a second counts.
    $script:missingTicks += 1
    if ($script:seenFile -and $script:missingTicks -ge 5) { Stop-Tray 'view file removed' }
    return
  }
  $script:seenFile = $true
  $script:missingTicks = 0
  # A failed read, such as during a write, waits for the next tick. The file is UTF-8, which
  # Windows PowerShell 5.1 would not assume by itself.
  try { $text = [System.IO.File]::ReadAllText($viewFile, [System.Text.Encoding]::UTF8) } catch { return }
  if ($text -eq $script:lastText) { return }
  $script:lastText = $text
  try {
    Show-View ($text | ConvertFrom-Json)
    Write-Trace 'view shown'
  } catch {
    [Console]::Error.WriteLine("The tray icon could not show a view: $($_.Exception.Message)")
  }
})
$timer.Start()
Write-Trace 'ready'
try {
  [System.Windows.Forms.Application]::Run()
} finally {
  # Without this, the icon stays in the tray until the mouse passes over it.
  $notifyIcon.Visible = $false
  $notifyIcon.Dispose()
}
