# Installs Agent Hub on Windows with one line in PowerShell, with no administrator rights:
#   irm https://github.com/guplem/AgentHub/releases/latest/download/install.ps1 | iex
#
# What it does, in order:
#   1. It downloads Agent Hub from the latest release on GitHub.
#   2. It checks the download against SHA256SUMS, the list of the release.
#   3. It puts it in %LOCALAPPDATA%\Programs\AgentHub and adds that folder to your PATH.
#   4. It makes Agent Hub start when you sign in, starts it and opens its page.
# Running it again updates Agent Hub and keeps the data.
#
# For tests (scripts/smoke-install.ts, test/unit/install/): AGENTHUB_INSTALL_FROM takes another place
# (a folder or an address), AGENTHUB_INSTALL_NO_OPEN=1 opens no browser, AGENTHUB_LANG=en|es|ca
# picks the language. NO_COLOR, or an output that is no window, gives plain lines.
#
# The script never calls `exit`: under `irm | iex`, that would close the person's window. All of it
# runs inside `& { ... }`, so its functions and settings do not stay in the person's session.
# Adapted from Eva's install.ps1 (MIT).

& {
  $ErrorActionPreference = 'Stop'

  # --- Texts ---------------------------------------------------------------------------------------

  # ASCII with \u escapes: Windows PowerShell 5.1 may read a downloaded script in another encoding,
  # which would break the accents.
  $texts = @{
    en = @{
      hello = 'Hello! This puts Agent Hub on your computer.'
      helloAgain = 'Hello again! This brings your Agent Hub up to date.\nYour agents and your chats stay as they are.'
      calm = 'It takes a minute or two, and you do not have to do anything.\nYou need no administrator password.'
      downloading = 'Downloading'
      downloaded = 'Downloaded'
      amount = '{0}%   {1} of {2} MB'
      checking = 'Checking that it is the real one'
      checked = 'Checked: it is the real one'
      placing = 'Putting it in its place'
      placed = 'In its place'
      starting = 'Starting it. The first time can take a minute'
      started = 'Started'
      ready = 'Agent Hub is ready!'
      opens = 'Your browser opens it now. You can close this window.'
      address = 'If the browser does not open, write this address in it:'
      addressOnly = 'Write this address in your browser:'
      next = 'From now on, it starts by itself with the computer.\nIts icon is near the clock.'
      nextByHand = 'It could not be set to start with the computer.\nYou can turn that on in Agent Hub, in Settings.'
      cancelled = 'You stopped the install. To start again, paste the same line.'
      problem = 'The install did not finish, but your computer is fine.'
      offline = 'There is no internet connection, or it is very weak.'
      offlineDo = 'Check the internet. Then paste the same line again.'
      cutOff = 'The download stopped before the end.'
      cutOffDo = 'Check the internet. Then paste the same line again.'
      away = 'The place that keeps Agent Hub does not answer well right now. It is not your computer.'
      awayDo = 'Wait a few minutes. Then paste the same line again.'
      damaged = 'The download did not arrive as it should, so it was not used.'
      damagedDo = 'Paste the same line again.'
      diskFull = 'There is no room left on the disk of this computer.'
      diskFullDo = 'Empty the recycle bin, or delete something big. Then paste the same line again.'
      stillOpen = 'Agent Hub is open, and it has to close first.'
      stillOpenDo = 'Right-click its icon near the clock and choose Quit Agent Hub. Then paste the same line again.'
      held = 'Another program holds the file. Often it is the antivirus, which looks at new programs first.'
      heldDo = 'Wait two minutes. Then paste the same line again.'
      noBuild = 'Agent Hub needs Windows 10 or 11 of 64 bits, and this computer has another one.'
      notStarted = 'Agent Hub is installed, but it did not start.'
      notStartedDo = 'Restart the computer. Agent Hub starts by itself when you sign in.'
      other = 'Something unexpected happened.'
      otherDo = 'Paste the same line again.'
      guide = 'If it happens again, this page helps you:'
      detail = 'For the person who helps you: {0}'
    }
    es = @{
      hello = '\u00a1Hola! Vamos a poner Agent Hub en tu ordenador.'
      helloAgain = '\u00a1Hola de nuevo! Vamos a poner al d\u00eda tu Agent Hub.\nTus agentes y tus chats se quedan como est\u00e1n.'
      calm = 'Tarda uno o dos minutos y no tienes que hacer nada.\nNo hace falta la contrase\u00f1a de administrador.'
      downloading = 'Descargando'
      downloaded = 'Descargado'
      amount = '{0} %   {1} de {2} MB'
      checking = 'Comprobando que es el aut\u00e9ntico'
      checked = 'Comprobado: es el aut\u00e9ntico'
      placing = 'Poni\u00e9ndolo en su sitio'
      placed = 'En su sitio'
      starting = 'Arrancando. La primera vez puede tardar un minuto'
      started = 'En marcha'
      ready = '\u00a1Agent Hub est\u00e1 listo!'
      opens = 'Tu navegador lo abre ahora. Ya puedes cerrar esta ventana.'
      address = 'Si el navegador no se abre, escribe en \u00e9l esta direcci\u00f3n:'
      addressOnly = 'Escribe esta direcci\u00f3n en el navegador:'
      next = 'A partir de ahora arranca solo con el ordenador.\nTienes su icono junto al reloj.'
      nextByHand = 'No se ha podido hacer que arranque con el ordenador.\nPuedes activarlo en Agent Hub, en Ajustes.'
      cancelled = 'Has parado la instalaci\u00f3n. Para empezar otra vez, pega la misma l\u00ednea.'
      problem = 'La instalaci\u00f3n no ha terminado, pero tu ordenador est\u00e1 bien.'
      offline = 'No hay conexi\u00f3n a internet, o es muy d\u00e9bil.'
      offlineDo = 'Comprueba internet. Luego pega otra vez la misma l\u00ednea.'
      cutOff = 'La descarga se ha parado antes de terminar.'
      cutOffDo = 'Comprueba internet. Luego pega otra vez la misma l\u00ednea.'
      away = 'El lugar donde se guarda Agent Hub no responde bien ahora mismo. No es cosa de tu ordenador.'
      awayDo = 'Espera unos minutos. Luego pega otra vez la misma l\u00ednea.'
      damaged = 'La descarga no ha llegado como deb\u00eda, as\u00ed que no se ha usado.'
      damagedDo = 'Pega otra vez la misma l\u00ednea.'
      diskFull = 'No queda espacio en el disco de este ordenador.'
      diskFullDo = 'Vac\u00eda la papelera o borra algo grande. Luego pega otra vez la misma l\u00ednea.'
      stillOpen = 'Agent Hub est\u00e1 abierto, y antes hay que cerrarlo.'
      stillOpenDo = 'Haz clic derecho en su icono, junto al reloj, y elige Cerrar Agent Hub. Luego pega otra vez la misma l\u00ednea.'
      held = 'Otro programa tiene cogido el archivo. Suele ser el antivirus, que mira primero los programas nuevos.'
      heldDo = 'Espera dos minutos. Luego pega otra vez la misma l\u00ednea.'
      noBuild = 'Agent Hub necesita Windows 10 u 11 de 64 bits, y este ordenador tiene otro.'
      notStarted = 'Agent Hub est\u00e1 instalado, pero no ha arrancado.'
      notStartedDo = 'Reinicia el ordenador. Agent Hub arranca solo al iniciar sesi\u00f3n.'
      other = 'Ha pasado algo inesperado.'
      otherDo = 'Pega otra vez la misma l\u00ednea.'
      guide = 'Si vuelve a pasar, esta p\u00e1gina te ayuda:'
      detail = 'Para quien te ayude: {0}'
    }
    ca = @{
      hello = 'Hola! Posarem Agent Hub al teu ordinador.'
      helloAgain = 'Hola de nou! Posarem al dia el teu Agent Hub.\nEls teus agents i els teus xats es queden com estan.'
      calm = "Triga un o dos minuts i no has de fer res.\nNo cal la contrasenya d'administrador."
      downloading = 'Baixant'
      downloaded = 'Baixat'
      amount = '{0} %   {1} de {2} MB'
      checking = "Comprovant que \u00e9s l'aut\u00e8ntic"
      checked = "Comprovat: \u00e9s l'aut\u00e8ntic"
      placing = 'Posant-lo al seu lloc'
      placed = 'Al seu lloc'
      starting = 'Engegant. La primera vegada pot trigar un minut'
      started = 'En marxa'
      ready = 'Agent Hub ja est\u00e0 a punt!'
      opens = "El navegador l'obre ara. Ja pots tancar aquesta finestra."
      address = "Si el navegador no s'obre, escriu-hi aquesta adre\u00e7a:"
      addressOnly = 'Escriu aquesta adre\u00e7a al navegador:'
      next = "A partir d'ara s'engega sol amb l'ordinador.\nTens la seva icona al costat del rellotge."
      nextByHand = "No s'ha pogut fer que s'engegui amb l'ordinador.\nHo pots activar a Agent Hub, a Configuraci\u00f3."
      cancelled = 'Has aturat la instal\u00b7laci\u00f3. Per tornar a comen\u00e7ar, enganxa la mateixa l\u00ednia.'
      problem = "La instal\u00b7laci\u00f3 no s'ha acabat, per\u00f2 el teu ordinador est\u00e0 b\u00e9."
      offline = 'No hi ha connexi\u00f3 a internet, o \u00e9s molt feble.'
      offlineDo = 'Comprova internet. Despr\u00e9s torna a enganxar la mateixa l\u00ednia.'
      cutOff = "La baixada s'ha aturat abans d'acabar."
      cutOffDo = 'Comprova internet. Despr\u00e9s torna a enganxar la mateixa l\u00ednia.'
      away = 'El lloc on es guarda Agent Hub no respon b\u00e9 ara mateix. No \u00e9s cosa del teu ordinador.'
      awayDo = 'Espera uns minuts. Despr\u00e9s torna a enganxar la mateixa l\u00ednia.'
      damaged = "La baixada no ha arribat com calia, aix\u00ed que no s'ha fet servir."
      damagedDo = 'Torna a enganxar la mateixa l\u00ednia.'
      diskFull = "No queda espai al disc d'aquest ordinador."
      diskFullDo = 'Buida la paperera o esborra alguna cosa grossa. Despr\u00e9s torna a enganxar la mateixa l\u00ednia.'
      stillOpen = "Agent Hub \u00e9s obert, i abans s'ha de tancar."
      stillOpenDo = 'Fes clic dret a la seva icona, al costat del rellotge, i tria Tanca Agent Hub. Despr\u00e9s torna a enganxar la mateixa l\u00ednia.'
      held = "Un altre programa t\u00e9 agafat el fitxer. Sovint \u00e9s l'antivirus, que primer es mira els programes nous."
      heldDo = 'Espera dos minuts. Despr\u00e9s torna a enganxar la mateixa l\u00ednia.'
      noBuild = 'Agent Hub necessita Windows 10 o 11 de 64 bits, i aquest ordinador en t\u00e9 un altre.'
      notStarted = "Agent Hub est\u00e0 instal\u00b7lat, per\u00f2 no s'ha engegat."
      notStartedDo = "Reinicia l'ordinador. Agent Hub s'engega sol en iniciar sessi\u00f3."
      other = 'Ha passat una cosa inesperada.'
      otherDo = 'Torna a enganxar la mateixa l\u00ednia.'
      guide = "Si torna a passar, aquesta p\u00e0gina t'ajuda:"
      detail = "Per a qui t'ajudi: {0}"
    }
  }

  function Get-Language {
    $language = $env:AGENTHUB_LANG
    if (-not $language) { $language = [Globalization.CultureInfo]::CurrentUICulture.TwoLetterISOLanguageName }
    if ($texts.ContainsKey($language)) { return $language }
    return 'en'
  }

  function Get-Text($key) { return [regex]::Unescape($texts[(Get-Language)][$key]) }

  # --- Drawing -------------------------------------------------------------------------------------

  # Sentences keep the colour of the window. Only marks and the bar have a colour, one that reads on
  # a dark, a blue and a white window. `Name` is for a window that does not know exact colours.
  $escape = [char]27
  $inks = @{
    teal = @{ Exact = '18;165;148'; Name = 'DarkCyan' }
    green = @{ Exact = '46;168;106'; Name = 'DarkGreen' }
    amber = @{ Exact = '208;138;30'; Name = 'Yellow' }
    grey = @{ Exact = '128;136;140'; Name = 'DarkGray' }
  }

  $screen = @{ Live = $false; Codes = $false; Drawn = 0; Step = ''; Clock = [Diagnostics.Stopwatch]::StartNew(); Last = 0 }

  # Characters that every font of a Windows console has (the old code pages 437 and 850 had them).
  # A window with another alphabet can lack them, and gets plain ones.
  $signs = @{ Tick = '[ok]'; Full = '#'; Empty = '-'; Dots = @('.  ', '.. ', '...', '.. '); Mark = $null }
  function Use-Drawings {
    $big = [string][char]0x2022; $small = [string][char]0x00B7
    $signs.Tick = " $([char]0x221A) "
    $signs.Full = [string][char]0x25A0; $signs.Empty = $small
    $signs.Dots = @("$big$small$small", "$small$big$small", "$small$small$big", "$small$big$small")
    # The mark of Agent Hub: a speech bubble with three dots. The middle row is white on teal.
    $top = [string][char]0x2584; $bottom = [string][char]0x2580; $block = [string][char]0x2588
    $signs.Mark = @(($top * 9), "  $big $big $big  ", "$bottom$bottom$block$($bottom * 6)")
  }

  # True when the window understands colour codes. One that does not prints them, so the cursor moves.
  function Test-Codes {
    if (-not $Host.UI.SupportsVirtualTerminal) { return $false }
    $before = [Console]::CursorLeft
    Write-Host "$escape[0m" -NoNewline
    if ([Console]::CursorLeft -eq $before) { return $true }
    Write-Host "`r      `r" -NoNewline
    return $false
  }

  function Open-Screen {
    try {
      $window = -not [Console]::IsOutputRedirected -and $Host.Name -eq 'ConsoleHost' -and [Console]::WindowWidth -gt 0
    } catch { $window = $false }
    if (-not $window -or $env:NO_COLOR) { return }
    $screen.Live = $true
    [Console]::CursorVisible = $false
    $screen.Codes = Test-Codes
    if (@(437, 850, 858, 1252, 65001) -contains [Console]::OutputEncoding.CodePage) { Use-Drawings }
  }

  # A line that is half drawn goes away, and the cursor comes back.
  function Close-Screen {
    if (-not $screen.Live) { return }
    if ($screen.Drawn -gt 0) { Write-Pieces @(, @('', '')); Write-Host "`r" -NoNewline }
    [Console]::CursorVisible = $true
  }

  # The columns that a line can use. The last one stays free: a window would wrap there.
  function Get-Room {
    if (-not $screen.Live) { return 1000 }
    return [Math]::Max(20, [Console]::WindowWidth - 1)
  }

  function Write-Ink($text, $ink) {
    if (-not $screen.Live -or -not $ink) { Write-Host $text -NoNewline }
    elseif ($screen.Codes) { Write-Host "$escape[38;2;$($inks[$ink].Exact)m$text$escape[0m" -NoNewline }
    else { Write-Host $text -NoNewline -ForegroundColor $inks[$ink].Name }
  }

  function Write-WhiteOnTeal($text) {
    if ($screen.Codes) { Write-Host "$escape[1;38;2;255;255;255;48;2;$($inks.teal.Exact)m$text$escape[0m" -NoNewline }
    else { Write-Host $text -NoNewline -ForegroundColor White -BackgroundColor $inks.teal.Name }
  }

  # Draws the line of the running step again, from pairs of a text and its colour.
  function Write-Pieces($pieces) {
    $room = Get-Room
    $length = 0
    Write-Host "`r" -NoNewline
    foreach ($piece in $pieces) {
      $text = $piece[0]
      if ($length + $text.Length -gt $room) { $text = $text.Substring(0, $room - $length) }
      Write-Ink $text $piece[1]
      $length += $text.Length
    }
    Write-Host (' ' * [Math]::Max(0, [Math]::Min($screen.Drawn, $room) - $length)) -NoNewline
    $screen.Drawn = $length
  }

  # Cuts a text into lines at its spaces. A longer word, such as an address, stays whole.
  function Split-Text($text, $width) {
    foreach ($sentence in $text -split "`n") {
      $line = ''
      foreach ($word in $sentence -split ' ') {
        if ($line -and $line.Length + 1 + $word.Length -gt $width) { $line; $line = $word }
        elseif ($line) { $line = "$line $word" }
        else { $line = $word }
      }
      $line
    }
  }

  function Write-Words($text, $ink) {
    foreach ($line in Split-Text $text ([Math]::Min((Get-Room) - 3, $(if ($screen.Live) { 72 } else { 1000 })))) {
      Write-Host '   ' -NoNewline
      Write-Ink $line $ink
      Write-Host ''
    }
  }

  # The bar for `done` of `total` bytes: how many of its `width` cells are full, and the percent.
  function Measure-Bar($done, $total, $width) {
    $part = [Math]::Min(1.0, $done / $total)
    return @{ Full = [int][Math]::Floor($part * $width); Percent = [int][Math]::Floor($part * 100) }
  }

  # Draws the running step: three dots that move and, when the end is known, a true bar.
  function Show-Step($done = 0, $total = 0) {
    $now = $screen.Clock.ElapsedMilliseconds
    if (-not $screen.Live -or -not $screen.Step -or ($now - $screen.Last -lt 90 -and $done -lt $total)) { return }
    $screen.Last = $now
    $dots = $signs.Dots[[Math]::Floor($now / 220) % 4]
    $label = "  $(Get-Text $screen.Step)"
    $pieces = @(@("   $dots", 'teal'), @($label, ''))
    if ($total -gt 0) {
      $percent = (Measure-Bar $done $total 1).Percent
      $amount = (Get-Text 'amount') -f "$percent".PadLeft(3), [Math]::Floor($done / 1e6), [Math]::Floor($total / 1e6)
      $width = (Get-Room) - 6 - $label.Length - 4 - $amount.Length
      # A narrow window shows the bar and the percent alone.
      if ($width -lt 8) { $amount = ($amount -split '   ')[0]; $width = (Get-Room) - 6 - $label.Length - 4 - $amount.Length }
      $width = [Math]::Max(4, [Math]::Min(28, $width))
      $full = (Measure-Bar $done $total $width).Full
      $pieces += , @("  $($signs.Full * $full)", 'teal')
      $pieces += , @("$($signs.Empty * ($width - $full))", 'grey')
      $pieces += , @("  $amount", '')
    }
    Write-Pieces $pieces
  }

  function Start-Step($key) {
    $screen.Step = $key
    if ($screen.Live) { $screen.Last = -1000; Show-Step } else { Write-Host "   $(Get-Text $key)..." }
  }

  function Complete-Step($key) {
    if ($screen.Live) { Write-Pieces @(@("   $($signs.Tick)", 'green'), @("  $(Get-Text $key)", '')) }
    else { Write-Host "   [ok] $(Get-Text $key)" -NoNewline }
    Write-Host ''
    $screen.Drawn = 0
    $screen.Step = ''
  }

  # The step that did not work stays in sight, with no half bar.
  function Stop-Step {
    if (-not $screen.Live -or -not $screen.Step) { return }
    Write-Pieces @(@('    ! ', 'amber'), @("  $(Get-Text $screen.Step)", ''))
    Write-Host ''
    $screen.Drawn = 0
  }

  function Write-Opening($again) {
    Write-Host ''
    if ($signs.Mark) {
      Write-Ink "   $($signs.Mark[0])" 'teal'
      Write-Host "`n   " -NoNewline
      Write-WhiteOnTeal $signs.Mark[1]
      Write-Host '   Agent Hub'
      Write-Ink "   $($signs.Mark[2])" 'teal'
      Write-Host ''
    } else { Write-Ink '   Agent Hub' 'teal'; Write-Host '' }
    Write-Host ''
    Write-Words (Get-Text $(if ($again) { 'helloAgain' } else { 'hello' }))
    Write-Words (Get-Text 'calm')
    Write-Host ''
  }

  function Write-Ending($address, $alone, $opens) {
    Write-Host ''
    Write-Words (Get-Text 'ready') 'green'
    Write-Host ''
    if ($opens) { Write-Words (Get-Text 'opens') }
    Write-Words (Get-Text $(if ($opens) { 'address' } else { 'addressOnly' }))
    Write-Words $address 'teal'
    Write-Host ''
    Write-Words (Get-Text $(if ($alone) { 'next' } else { 'nextByHand' }))
    Write-Host ''
  }

  # What happened, the next thing to do, and the detail in small.
  function Write-Problem($problem, $detail) {
    Write-Host ''
    if ($problem -ne 'notStarted') { Write-Words (Get-Text 'problem') 'amber'; Write-Host '' }
    Write-Words (Get-Text $problem)
    # On a computer where Agent Hub can never run, another try would not help.
    if ($problem -ne 'noBuild') {
      Write-Words (Get-Text "${problem}Do")
      Write-Host ''
      Write-Words (Get-Text 'guide')
      Write-Words "https://github.com/guplem/AgentHub/blob/main/docs/install/$(Get-Language).md" 'teal'
    }
    if ($detail) { Write-Host ''; Write-Words ((Get-Text 'detail') -f ($detail -replace '\s+', ' ')) 'grey' }
    Write-Host ''
  }

  # --- The install ---------------------------------------------------------------------------------

  $from = if ($env:AGENTHUB_INSTALL_FROM) { $env:AGENTHUB_INSTALL_FROM } else { 'https://github.com/guplem/AgentHub/releases/latest/download' }
  $asset = 'agenthub-windows-x64.exe'
  $folder = Join-Path $env:LOCALAPPDATA 'Programs\AgentHub'
  $target = Join-Path $folder 'agenthub.exe'
  $state = @{ Problem = 'other'; Detail = ''; Finished = $false }

  # Ends the install with a problem that has its own text.
  function Stop-Install($problem, $detail) {
    $state.Problem = $problem
    $state.Detail = $detail
    throw $problem
  }

  # The problem behind an error of Windows, or $null: a full disk, or a file that the antivirus took.
  function Get-FileProblem($exception) {
    for ($cause = $exception; $cause; $cause = $cause.InnerException) {
      if (@(0x80070070, 0x80070027) -contains $cause.HResult) { return 'diskFull' }
      if (@(0x800700E1, 0x800700E2) -contains $cause.HResult) { return 'held' }
      if ($cause -is [ComponentModel.Win32Exception] -and @(225, 226) -contains $cause.NativeErrorCode) { return 'held' }
    }
    return $null
  }

  # Downloads a file of the release, from an address or a folder. The window draws while the system
  # copies in large blocks, so the drawing does not slow the download.
  function Save-File($name, $to) {
    $answer = $null; $source = $null; $file = $null; $done = 0
    try {
      if (Test-Path -LiteralPath $from -PathType Container) {
        $source = [IO.File]::OpenRead((Join-Path $from $name))
        $total = $source.Length
      } else {
        $request = [Net.WebRequest]::Create("$from/$name")
        $request.UserAgent = 'AgentHub-Install'
        $asked = $request.GetResponseAsync()
        $clock = [Diagnostics.Stopwatch]::StartNew()
        while (-not $asked.Wait(100)) {
          if ($clock.Elapsed.TotalSeconds -gt 60) { $request.Abort(); throw 'No answer for 60 seconds.' }
          Show-Step
        }
        $answer = $asked.Result
        $total = $answer.ContentLength
        $source = $answer.GetResponseStream()
      }
      $file = [IO.File]::Create($to)
      $copy = $source.CopyToAsync($file, 1MB)
      $clock = [Diagnostics.Stopwatch]::StartNew()
      while (-not $copy.Wait(100)) {
        if ($file.Position -gt $done) { $done = $file.Position; $clock.Restart() }
        elseif ($clock.Elapsed.TotalSeconds -gt 60) { throw 'No data for 60 seconds.' }
        Show-Step $done $(if ($total -gt 1e6) { $total } else { 0 })
      }
      $done = $file.Length
      if ($total -ge 0 -and $done -ne $total) { throw "$done of $total bytes arrived." }
      if ($total -gt 1e6) { Show-Step $total $total }
    } catch {
      $detail = $_.Exception.GetBaseException().Message
      if ($file) { $done = $file.Position }
      $problem = Get-FileProblem $_.Exception
      $refused = $false
      for ($cause = $_.Exception; $cause; $cause = $cause.InnerException) {
        if ($cause -is [IO.FileNotFoundException] -or ($cause -is [Net.WebException] -and $cause.Response)) { $refused = $true }
      }
      if ($problem) { Stop-Install $problem $detail }
      if ($refused) { Stop-Install 'away' $detail }
      Stop-Install $(if ($done -gt 0) { 'cutOff' } else { 'offline' }) $detail
    } finally {
      foreach ($open in $source, $answer, $file) { if ($open) { $open.Dispose() } }
    }
  }

  # Compares the download with its line in SHA256SUMS: "<hash>  <name>", or "<hash> *<name>".
  function Confirm-Download($download, $sums) {
    $expected = $null
    foreach ($line in [IO.File]::ReadAllLines($sums)) {
      $parts = $line.Trim() -split '\s+'
      if ($parts.Count -ge 2 -and $parts[1].TrimStart('*') -eq $asset) { $expected = $parts[0] }
    }
    if (-not $expected) { Stop-Install 'away' "SHA256SUMS does not name $asset." }
    # Not Get-FileHash: a PowerShell started from another one can inherit a module path that hides it.
    $sha = [Security.Cryptography.SHA256]::Create()
    $stream = $null
    try {
      $stream = [IO.File]::OpenRead($download)
      $block = New-Object byte[] 4MB
      while (($read = $stream.Read($block, 0, $block.Length)) -gt 0) {
        [void]$sha.TransformBlock($block, 0, $read, $null, 0)
        Show-Step
      }
      [void]$sha.TransformFinalBlock($block, 0, 0)
    } catch {
      Stop-Install 'held' $_.Exception.GetBaseException().Message
    } finally { if ($stream) { $stream.Dispose() } }
    $actual = [BitConverter]::ToString($sha.Hash) -replace '-', ''
    if ($actual -ne $expected) { Stop-Install 'damaged' "SHA-256 $($actual.Substring(0, 12).ToLowerInvariant()), not $($expected.Substring(0, [Math]::Min(12, $expected.Length)))." }
  }

  # Moves a file. An antivirus can hold a new file for a moment, so this tries for up to 20 seconds.
  function Move-File($path, $to, $problem) {
    $clock = [Diagnostics.Stopwatch]::StartNew()
    while ($true) {
      try { [IO.File]::Move($path, $to); return } catch {
        $known = Get-FileProblem $_.Exception
        if ($known -or $clock.Elapsed.TotalSeconds -gt 20 -or -not [IO.File]::Exists($path)) {
          Stop-Install $(if ($known) { $known } else { $problem }) $_.Exception.GetBaseException().Message
        }
        Start-Sleep -Milliseconds 100
        Show-Step
      }
    }
  }

  function Install-Program($download) {
    [void][IO.Directory]::CreateDirectory($folder)
    if (-not [IO.File]::Exists($target)) { Move-File $download $target 'held'; return }
    # A running Agent Hub holds its file. Windows cannot overwrite it, but it can rename it. Its
    # supervisor may still run `.old` from the last update: then the old file gets a unique name,
    # which the next update removes (asideName in src/server/platform/self-update.ts).
    $aside = "$target.old"
    try { [IO.File]::Delete($aside) } catch { $aside = "$target.old-$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())" }
    Move-File $target $aside 'stillOpen'
    $placed = $false
    try { Move-File $download $target 'held'; $placed = $true } finally {
      # Without the new program, the person keeps the one that they had.
      if (-not $placed) { try { [IO.File]::Move($aside, $target) } catch { } }
    }
  }

  # The person can type `agenthub` in a new window. The raw value keeps entries such as
  # %USERPROFILE%\bin as they are.
  function Add-FolderToPath {
    $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
    try {
      $userPath = [string]$key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
      if (($userPath -split ';') -notcontains $folder) {
        $kind = if ($null -ne $key.GetValue('Path')) { $key.GetValueKind('Path') } else { [Microsoft.Win32.RegistryValueKind]::ExpandString }
        $key.SetValue('Path', (($userPath.TrimEnd(';') + ';' + $folder).TrimStart(';')), $kind)
        # A change through .NET tells open programs, such as Explorer, to read the new PATH.
        [Environment]::SetEnvironmentVariable('AGENTHUB_INSTALL_PATH_CHANGED', '1', 'User')
        [Environment]::SetEnvironmentVariable('AGENTHUB_INSTALL_PATH_CHANGED', $null, 'User')
      }
    } finally {
      $key.Close()
    }
    if (($env:Path -split ';') -notcontains $folder) { $env:Path = "$env:Path;$folder" }
  }

  # Runs `agenthub <words>` in this same window, and keeps what it prints out of the picture.
  function Invoke-AgentHub($words) {
    $start = New-Object Diagnostics.ProcessStartInfo $target, $words
    $start.UseShellExecute = $false
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $start.StandardOutputEncoding = [Text.Encoding]::UTF8
    $start.StandardErrorEncoding = [Text.Encoding]::UTF8
    try { $process = [Diagnostics.Process]::Start($start) } catch {
      $known = Get-FileProblem $_.Exception
      Stop-Install $(if ($known) { $known } else { 'notStarted' }) $_.Exception.GetBaseException().Message
    }
    $printed = $process.StandardOutput.ReadToEndAsync()
    $failed = $process.StandardError.ReadToEndAsync()
    while (-not $process.WaitForExit(100)) { Show-Step }
    # What Agent Hub started can keep these two open, so this waits only a moment for their end.
    [void][Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($printed, $failed), 3000)
    if ($screen.Live) { $screen.Codes = Test-Codes; [Console]::CursorVisible = $false }
    return @{
      Worked = $process.ExitCode -eq 0
      Out = $(if ($printed.IsCompleted) { $printed.Result } else { '' })
      Error = $(if ($failed.IsCompleted) { $failed.Result } else { '' })
    }
  }

  function Install-AgentHub {
    Write-Opening ([IO.File]::Exists($target))
    # Windows 11 on an ARM processor runs the x64 program too.
    if (-not [Environment]::Is64BitOperatingSystem) { Stop-Install 'noBuild' }
    $temp = Join-Path ([IO.Path]::GetTempPath()) ('agenthub-install-' + [guid]::NewGuid())
    try {
      [void][IO.Directory]::CreateDirectory($temp)
      $sums = Join-Path $temp 'SHA256SUMS'
      $download = Join-Path $temp $asset
      Start-Step 'downloading'
      Save-File 'SHA256SUMS' $sums
      Save-File $asset $download
      Complete-Step 'downloaded'
      Start-Step 'checking'
      Confirm-Download $download $sums
      Complete-Step 'checked'
      Start-Step 'placing'
      Install-Program $download
      Add-FolderToPath
      Complete-Step 'placed'
    } finally {
      try { [IO.Directory]::Delete($temp, $true) } catch { }
    }

    # It picks the port, sets the start at sign-in, stops an older version and starts the new one.
    Start-Step 'starting'
    $env:AGENTHUB_LANG = Get-Language
    $result = Invoke-AgentHub 'service install'
    $alone = $result.Worked
    if (-not $alone) { $result = Invoke-AgentHub 'start' }
    if (-not $result.Worked) { Stop-Install 'notStarted' $result.Error }
    Complete-Step 'started'
    $address = if ($result.Out -match 'http://127\.0\.0\.1:\d+') { $Matches[0] } else { 'http://127.0.0.1:7460' }
    $opens = $env:AGENTHUB_INSTALL_NO_OPEN -ne '1'
    Write-Ending $address $alone $opens
    if ($opens) { try { [void](Invoke-AgentHub 'open') } catch { } }
  }

  function Start-Install {
    $before = @{ Language = $env:AGENTHUB_LANG; Protocols = [Net.ServicePointManager]::SecurityProtocol }
    try {
      # Windows PowerShell 5.1 can start with no TLS 1.2, and GitHub needs it.
      [Net.ServicePointManager]::SecurityProtocol = $before.Protocols -bor [Net.SecurityProtocolType]::Tls12
      Open-Screen
      Install-AgentHub
      $state.Finished = $true
    } catch {
      if ($state.Problem -eq 'other') { $state.Detail = $_.Exception.GetBaseException().Message }
      Stop-Step
      Write-Problem $state.Problem $state.Detail
      $state.Finished = $true
    } finally {
      # This also runs after Ctrl+C. The person's session stays as it was.
      Close-Screen
      if (-not $state.Finished) { Write-Words (Get-Text 'cancelled'); Write-Host '' }
      $env:AGENTHUB_LANG = $before.Language
      [Net.ServicePointManager]::SecurityProtocol = $before.Protocols
    }
  }

  Start-Install
}
