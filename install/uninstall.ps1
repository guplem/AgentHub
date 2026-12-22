# Removes Agent Hub from Windows with one line in PowerShell:
#   irm https://github.com/guplem/AgentHub/releases/latest/download/uninstall.ps1 | iex
# It stops Agent Hub, removes its start at sign-in, deletes %LOCALAPPDATA%\Programs\AgentHub and
# takes that folder out of the PATH. Then it asks whether to delete your settings and chats too.
# Your agent folders always stay where they are.
# AGENTHUB_UNINSTALL_YES=1 answers yes to the first question and no to the second, for the CI.
# The script never calls `exit`: under `irm | iex`, that would close the person's window. All of it
# runs inside `& { ... }`, so its functions do not stay in the person's session.
# The look is that of install.ps1.
# Adapted from Eva's uninstall.ps1 (MIT).

& {
  # ASCII with \u escapes: Windows PowerShell 5.1 may read a downloaded script in another encoding,
  # which would break the accents.
  $texts = @{
    en = @{
      title = 'This removes Agent Hub. The folders of your agents always stay.'
      askRemove = 'Remove Agent Hub from this computer? (y/n)'
      askData = 'Also delete your Agent Hub settings and chats? Your agent folders stay where they are. (y/n)'
      kept = 'Nothing was removed.'
      stopping = 'Stopping Agent Hub...'
      removing = 'Removing the Agent Hub program...'
      removedProgram = 'Agent Hub program removed.'
      removedData = 'Settings and chats deleted.'
      keptData = 'Your settings and chats stay.'
      done = 'Agent Hub is removed.'
      stopped = 'The uninstall stopped: {0}'
      incomplete = 'Agent Hub could not be removed completely. Restart the computer, then run the same line again.'
      dataHeld = 'Some of your settings could not be deleted. Restart the computer, then run the same line again.'
      again = 'Run the same line again. If it stops again, see the uninstall guide: https://github.com/guplem/AgentHub/blob/main/docs/install/en.md'
    }
    es = @{
      title = 'Esto quita Agent Hub. Las carpetas de tus agentes se quedan siempre.'
      askRemove = '\u00bfQuitar Agent Hub de este ordenador? (s/n)'
      askData = '\u00bfBorrar tambi\u00e9n tus ajustes y chats de Agent Hub? Tus carpetas de agentes se quedan donde est\u00e1n. (s/n)'
      kept = 'No se ha quitado nada.'
      stopping = 'Deteniendo Agent Hub...'
      removing = 'Quitando el programa de Agent Hub...'
      removedProgram = 'Programa de Agent Hub quitado.'
      removedData = 'Ajustes y chats borrados.'
      keptData = 'Tus ajustes y chats se quedan.'
      done = 'Agent Hub se ha quitado.'
      stopped = 'La desinstalaci\u00f3n se ha detenido: {0}'
      incomplete = 'Agent Hub no se ha podido quitar del todo. Reinicia el ordenador y vuelve a ejecutar la misma l\u00ednea.'
      dataHeld = 'No se han podido borrar algunos de tus ajustes. Reinicia el ordenador y vuelve a ejecutar la misma l\u00ednea.'
      again = 'Vuelve a ejecutar la misma l\u00ednea. Si se detiene otra vez, mira la gu\u00eda: https://github.com/guplem/AgentHub/blob/main/docs/install/es.md'
    }
    ca = @{
      title = 'Aix\u00f2 treu Agent Hub. Les carpetes dels teus agents es queden sempre.'
      askRemove = "Vols treure Agent Hub d'aquest ordinador? (s/n)"
      askData = "Vols esborrar tamb\u00e9 els teus ajustos i xats d'Agent Hub? Les teves carpetes d'agents es queden on s\u00f3n. (s/n)"
      kept = "No s'ha tret res."
      stopping = "S'est\u00e0 aturant Agent Hub..."
      removing = "S'est\u00e0 traient el programa d'Agent Hub..."
      removedProgram = "Programa d'Agent Hub tret."
      removedData = 'Ajustos i xats esborrats.'
      keptData = 'Els teus ajustos i xats es queden.'
      done = "Agent Hub s'ha tret."
      stopped = "La desinstal\u00b7laci\u00f3 s'ha aturat: {0}"
      incomplete = "No s'ha pogut treure Agent Hub del tot. Reinicia l'ordinador i torna a executar la mateixa l\u00ednia."
      dataHeld = "No s'han pogut esborrar alguns dels teus ajustos. Reinicia l'ordinador i torna a executar la mateixa l\u00ednia."
      again = "Torna a executar la mateixa l\u00ednia. Si s'atura un altre cop, mira la guia: https://github.com/guplem/AgentHub/blob/main/docs/install/ca.md"
    }
  }

  function Get-Language {
    $language = $env:AGENTHUB_LANG
    if ($language) { $language = ($language -split '[-_.]')[0].ToLowerInvariant() }
    else { $language = [Globalization.CultureInfo]::CurrentUICulture.TwoLetterISOLanguageName }
    if ($texts.ContainsKey($language)) { return $language }
    return 'en'
  }

  function Get-Text($key) { return [regex]::Unescape($texts[(Get-Language)][$key]) }

  # Colours and drawings, as in install.ps1. An output that is no window, or NO_COLOR, gets plain lines.
  $escape = [char]27
  $inks = @{
    teal = @{ Exact = '18;165;148'; Name = 'DarkCyan' }
    green = @{ Exact = '46;168;106'; Name = 'DarkGreen' }
    amber = @{ Exact = '208;138;30'; Name = 'Yellow' }
  }
  $screen = @{ Live = $false; Codes = $false; Drawings = $false }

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
    try { $window = -not [Console]::IsOutputRedirected -and $Host.Name -eq 'ConsoleHost' } catch { $window = $false }
    if (-not $window -or $env:NO_COLOR) { return }
    $screen.Live = $true
    $screen.Codes = Test-Codes
    $screen.Drawings = @(437, 850, 858, 1252, 65001) -contains [Console]::OutputEncoding.CodePage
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

  function Write-Opening {
    Write-Host ''
    if ($screen.Drawings) {
      $dot = [string][char]0x2022; $top = [string][char]0x2584; $bottom = [string][char]0x2580
      Write-Ink "   $($top * 9)" 'teal'
      Write-Host "`n   " -NoNewline
      Write-WhiteOnTeal "  $dot $dot $dot  "
      Write-Host '   Agent Hub'
      Write-Ink "   $bottom$bottom$([char]0x2588)$($bottom * 6)" 'teal'
    } else { Write-Ink '   Agent Hub' 'teal' }
    Write-Host "`n`n   $(Get-Text 'title')`n"
  }

  function Write-Done($key) {
    Write-Ink $(if ($screen.Drawings) { "    $([char]0x221A) " } else { '   [ok]' }) 'green'
    Write-Host " $(Get-Text $key)"
  }

  # True for a yes in the three languages.
  function Read-AgentHubYes($key) {
    $answer = (Read-Host "   $(Get-Text $key)").Trim().ToLowerInvariant()
    return @('y', 'yes', 's', 'si', [regex]::Unescape('s\u00ed')) -contains $answer
  }

  function Uninstall-AgentHub {
    $ErrorActionPreference = 'Stop'
    $auto = $env:AGENTHUB_UNINSTALL_YES -eq '1'
    $folder = Join-Path $env:LOCALAPPDATA 'Programs\AgentHub'
    $target = Join-Path $folder 'agenthub.exe'
    $dataHome = if ($env:AGENTHUB_HOME) { $env:AGENTHUB_HOME } else { Join-Path $env:APPDATA 'AgentHub' }

    Write-Opening
    $remove = if ($auto) { $true } else { Read-AgentHubYes 'askRemove' }
    if (-not $remove) {
      Write-Host "   $(Get-Text 'kept')"
      return
    }

    $env:AGENTHUB_LANG = Get-Language
    $serviceOk = $true
    if (Test-Path -LiteralPath $target) {
      Write-Host "   $(Get-Text 'stopping')"
      try { & $target stop | Out-Null } catch { }
      # `service remove` also removes the start at sign-in.
      try {
        & $target service remove | Out-Null
        if ($LASTEXITCODE -ne 0) { $serviceOk = $false }
      } catch { $serviceOk = $false }
    }

    Write-Host "   $(Get-Text 'removing')"
    # A file can stay held for a few seconds after Agent Hub stops, so this tries for about 20 seconds.
    # A leftover `agenthub.exe.old*` file alone is fine.
    $leftover = { @(Get-ChildItem -LiteralPath $folder -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -notlike 'agenthub.exe.old*' }) }
    for ($try = 0; $try -lt 20 -and (Test-Path -LiteralPath $folder); $try++) {
      try { Remove-Item -Recurse -Force -LiteralPath $folder -ErrorAction Stop } catch { }
      if (-not (Test-Path -LiteralPath $folder)) { break }
      if ((& $leftover).Count -eq 0) { break }
      Start-Sleep -Seconds 1
    }
    $programGone = (-not (Test-Path -LiteralPath $folder)) -or ((& $leftover).Count -eq 0)

    if ($programGone) {
      # Takes the folder out of the user's PATH, as install.ps1 added it. The raw value keeps the
      # other entries as they are.
      $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
      try {
        $userPath = [string]$key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
        $entries = @($userPath -split ';' | Where-Object { $_ -ne '' })
        $kept = @($entries | Where-Object { $_.TrimEnd('\') -ne $folder })
        if ($kept.Count -ne $entries.Count) {
          $kind = $key.GetValueKind('Path')
          $key.SetValue('Path', ($kept -join ';'), $kind)
          # A change through .NET tells open programs, such as Explorer, to read the new PATH.
          [Environment]::SetEnvironmentVariable('AGENTHUB_UNINSTALL_PATH_CHANGED', '1', 'User')
          [Environment]::SetEnvironmentVariable('AGENTHUB_UNINSTALL_PATH_CHANGED', $null, 'User')
        }
      } finally {
        $key.Close()
      }
    }
    if (-not ($programGone -and $serviceOk)) {
      Write-Host ''
      Write-Ink "   $(Get-Text 'incomplete')" 'amber'
      Write-Host ''
      return
    }
    Write-Done 'removedProgram'

    $deleteData = if ($auto) { $false } else { Read-AgentHubYes 'askData' }
    if ($deleteData) {
      try {
        if (Test-Path -LiteralPath $dataHome) { Remove-Item -Recurse -Force -LiteralPath $dataHome -ErrorAction Stop }
      } catch {
        Write-Host ''
        Write-Ink "   $(Get-Text 'dataHeld')" 'amber'
        Write-Host ''
        return
      }
      Write-Done 'removedData'
    } else {
      Write-Host "   $(Get-Text 'keptData')"
    }
    Write-Host ''
    Write-Ink "   $(Get-Text 'done')" 'green'
    Write-Host ''
    Write-Host ''
  }

  $before = $env:AGENTHUB_LANG
  try {
    Open-Screen
    Uninstall-AgentHub
  } catch {
    Write-Host ''
    Write-Ink "   $((Get-Text 'stopped') -f $_.Exception.Message)" 'amber'
    Write-Host ''
    Write-Host "   $(Get-Text 'again')"
  } finally {
    $env:AGENTHUB_LANG = $before
  }
}
