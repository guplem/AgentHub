# Removes Agent Hub from Windows with one line in PowerShell:
#   irm https://github.com/guplem/AgentHub/releases/latest/download/uninstall.ps1 | iex
# It stops Agent Hub, removes its start at sign-in, deletes %LOCALAPPDATA%\Programs\AgentHub and
# takes that folder out of the PATH. Then it asks whether to delete your settings and chats too.
# Your agent folders always stay where they are.
# AGENTHUB_UNINSTALL_YES=1 answers yes to the first question and no to the second, for the CI.
# The script never calls `exit`: under `irm | iex`, that would close the person's window.
# Adapted from Eva's uninstall.ps1 (MIT).

function Get-AgentHubText($key) {
  $texts = @{
    en = @{
      title = 'Agent Hub uninstall'
      askRemove = 'Remove Agent Hub from this computer? (y/n)'
      askData = 'Also delete your Agent Hub settings and chats? Your agent folders stay where they are. (y/n)'
      kept = '  Nothing was removed.'
      stopping = '  Stopping Agent Hub...'
      removing = '  Removing the Agent Hub program...'
      removedProgram = '  [ok] Agent Hub program removed.'
      removedData = '  [ok] Settings and chats deleted.'
      keptData = '  Your settings and chats stay.'
      done = 'Agent Hub is removed.'
      stopped = 'The uninstall stopped: {0}'
      incomplete = 'Agent Hub could not be removed completely. Restart the computer, then run the same line again.'
      dataHeld = 'Some of your settings could not be deleted. Restart the computer, then run the same line again.'
      again = 'Run the same line again. If it stops again, see the uninstall guide: https://github.com/guplem/AgentHub/blob/main/docs/install/en.md'
    }
    es = @{
      title = 'Desinstalaci\u00f3n de Agent Hub'
      askRemove = '\u00bfQuitar Agent Hub de este ordenador? (s/n)'
      askData = '\u00bfBorrar tambi\u00e9n tus ajustes y chats de Agent Hub? Tus carpetas de agentes se quedan donde est\u00e1n. (s/n)'
      kept = '  No se ha quitado nada.'
      stopping = '  Deteniendo Agent Hub...'
      removing = '  Quitando el programa de Agent Hub...'
      removedProgram = '  [ok] Programa de Agent Hub quitado.'
      removedData = '  [ok] Ajustes y chats borrados.'
      keptData = '  Tus ajustes y chats se quedan.'
      done = 'Agent Hub se ha quitado.'
      stopped = 'La desinstalaci\u00f3n se ha detenido: {0}'
      incomplete = 'Agent Hub no se ha podido quitar del todo. Reinicia el ordenador y vuelve a ejecutar la misma l\u00ednea.'
      dataHeld = 'No se han podido borrar algunos de tus ajustes. Reinicia el ordenador y vuelve a ejecutar la misma l\u00ednea.'
      again = 'Vuelve a ejecutar la misma l\u00ednea. Si se detiene otra vez, mira la gu\u00eda: https://github.com/guplem/AgentHub/blob/main/docs/install/es.md'
    }
    ca = @{
      title = "Desinstal\u00b7laci\u00f3 d'Agent Hub"
      askRemove = "Vols treure Agent Hub d'aquest ordinador? (s/n)"
      askData = "Vols esborrar tamb\u00e9 els teus ajustos i xats d'Agent Hub? Les teves carpetes d'agents es queden on s\u00f3n. (s/n)"
      kept = "  No s'ha tret res."
      stopping = "  S'est\u00e0 aturant Agent Hub..."
      removing = "  S'est\u00e0 traient el programa d'Agent Hub..."
      removedProgram = "  [ok] Programa d'Agent Hub tret."
      removedData = '  [ok] Ajustos i xats esborrats.'
      keptData = '  Els teus ajustos i xats es queden.'
      done = "Agent Hub s'ha tret."
      stopped = "La desinstal\u00b7laci\u00f3 s'ha aturat: {0}"
      incomplete = "No s'ha pogut treure Agent Hub del tot. Reinicia l'ordinador i torna a executar la mateixa l\u00ednia."
      dataHeld = "No s'han pogut esborrar alguns dels teus ajustos. Reinicia l'ordinador i torna a executar la mateixa l\u00ednia."
      again = "Torna a executar la mateixa l\u00ednia. Si s'atura un altre cop, mira la guia: https://github.com/guplem/AgentHub/blob/main/docs/install/ca.md"
    }
  }
  $language = [System.Globalization.CultureInfo]::CurrentUICulture.TwoLetterISOLanguageName
  if (-not $texts.ContainsKey($language)) { $language = 'en' }
  # The texts are ASCII with \u escapes: Windows PowerShell 5.1 may read a downloaded script
  # in another encoding, which would break the accents.
  return [regex]::Unescape($texts[$language][$key])
}

function Get-AgentHubLanguage {
  $language = [System.Globalization.CultureInfo]::CurrentUICulture.TwoLetterISOLanguageName
  if (@('en', 'es', 'ca') -contains $language) { return $language }
  return 'en'
}

# True for a yes in the three languages.
function Read-AgentHubYes($key) {
  $answer = (Read-Host (Get-AgentHubText $key)).Trim().ToLowerInvariant()
  return @('y', 'yes', 's', 'si', [regex]::Unescape('s\u00ed')) -contains $answer
}

function Uninstall-AgentHub {
  $ErrorActionPreference = 'Stop'
  $auto = $env:AGENTHUB_UNINSTALL_YES -eq '1'
  $folder = Join-Path $env:LOCALAPPDATA 'Programs\AgentHub'
  $target = Join-Path $folder 'agenthub.exe'
  $dataHome = if ($env:AGENTHUB_HOME) { $env:AGENTHUB_HOME } else { Join-Path $env:APPDATA 'AgentHub' }

  Write-Host ''
  Write-Host (Get-AgentHubText 'title')
  $remove = if ($auto) { $true } else { Read-AgentHubYes 'askRemove' }
  if (-not $remove) {
    Write-Host (Get-AgentHubText 'kept')
    return
  }

  $env:AGENTHUB_LANG = Get-AgentHubLanguage
  $serviceOk = $true
  if (Test-Path -LiteralPath $target) {
    Write-Host (Get-AgentHubText 'stopping')
    try { & $target stop | Out-Null } catch { }
    # `service remove` also removes the start at sign-in.
    try {
      & $target service remove | Out-Null
      if ($LASTEXITCODE -ne 0) { $serviceOk = $false }
    } catch { $serviceOk = $false }
  }

  Write-Host (Get-AgentHubText 'removing')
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
    Write-Host (Get-AgentHubText 'incomplete') -ForegroundColor Red
    return
  }
  Write-Host (Get-AgentHubText 'removedProgram')

  $deleteData = if ($auto) { $false } else { Read-AgentHubYes 'askData' }
  if ($deleteData) {
    try {
      if (Test-Path -LiteralPath $dataHome) { Remove-Item -Recurse -Force -LiteralPath $dataHome -ErrorAction Stop }
    } catch {
      Write-Host ''
      Write-Host (Get-AgentHubText 'dataHeld') -ForegroundColor Red
      return
    }
    Write-Host (Get-AgentHubText 'removedData')
  } else {
    Write-Host (Get-AgentHubText 'keptData')
  }
  Write-Host ''
  Write-Host (Get-AgentHubText 'done')
}

try {
  Uninstall-AgentHub
} catch {
  Write-Host ((Get-AgentHubText 'stopped') -f $_.Exception.Message) -ForegroundColor Red
  Write-Host (Get-AgentHubText 'again') -ForegroundColor Red
}
