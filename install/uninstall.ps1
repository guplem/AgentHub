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
  if (Test-Path -LiteralPath $target) {
    Write-Host (Get-AgentHubText 'stopping')
    # `service remove` stops Agent Hub and removes its start at sign-in.
    try { & $target service remove | Out-Null } catch { }
    try { & $target stop | Out-Null } catch { }
  }

  Write-Host (Get-AgentHubText 'removing')
  # A file can stay held for a moment after Agent Hub stops, so this tries a few times. A leftover
  # `.old` file that cannot go is fine: the folder then stays, and nothing is said.
  for ($try = 0; $try -lt 6 -and (Test-Path -LiteralPath $folder); $try++) {
    try { Remove-Item -Recurse -Force -LiteralPath $folder -ErrorAction Stop } catch { Start-Sleep -Seconds 1 }
  }
  if (Test-Path -LiteralPath $folder) {
    Get-ChildItem -LiteralPath $folder -Force -ErrorAction SilentlyContinue |
      Where-Object { $_.Name -notlike 'agenthub.exe.old*' } |
      Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
  }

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
  Write-Host (Get-AgentHubText 'removedProgram')

  $deleteData = if ($auto) { $false } else { Read-AgentHubYes 'askData' }
  if ($deleteData) {
    if (Test-Path -LiteralPath $dataHome) { Remove-Item -Recurse -Force -LiteralPath $dataHome }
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
}
