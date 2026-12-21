# Installs Agent Hub on Windows with one line in PowerShell, with no administrator rights:
#   irm https://github.com/guplem/AgentHub/releases/latest/download/install.ps1 | iex
# It downloads Agent Hub from the latest release, checks the download against SHA256SUMS, puts it in
# %LOCALAPPDATA%\Programs\AgentHub, adds that folder to the PATH, makes Agent Hub start at sign-in,
# starts it and opens the page. Running it again updates Agent Hub and keeps the data.
# AGENTHUB_INSTALL_FROM takes another place (a folder or an address), AGENTHUB_INSTALL_NO_OPEN=1
# opens no browser. The CI uses both (scripts/smoke-install.ts).
# The script never calls `exit`: under `irm | iex`, that would close the person's window.
# Adapted from Eva's install.ps1 (MIT).

function Get-AgentHubText($key) {
  $texts = @{
    en = @{
      title = 'Agent Hub install'
      downloading = '  Downloading Agent Hub...'
      checked = '  [ok] Downloaded and checked.'
      installed = '  [ok] Installed in {0}.'
      starting = '  Starting Agent Hub. This can take a minute...'
      ready = 'Agent Hub is ready. Your browser opens it now.'
      readyNoOpen = 'Agent Hub is ready.'
      noBuild = 'Agent Hub runs only on 64-bit Windows 10 or 11.'
      offline = 'The download did not work. Check the internet connection, then run the same line again.'
      notStarted = 'Agent Hub is installed, but it did not start. Restart the computer: it starts when you sign in.'
      noMatch = 'The download was damaged, so nothing was installed. Run the same line again.'
      noList = 'The release lists no Windows program. Try again later.'
      stopped = 'The install stopped: {0}'
      again = 'Run the same line again. If it stops again, see the install guide: https://github.com/guplem/AgentHub/blob/main/docs/install/en.md'
    }
    es = @{
      title = 'Instalaci\u00f3n de Agent Hub'
      downloading = '  Descargando Agent Hub...'
      checked = '  [ok] Descargado y comprobado.'
      installed = '  [ok] Instalado en {0}.'
      starting = '  Arrancando Agent Hub. Puede tardar un minuto...'
      ready = 'Agent Hub est\u00e1 listo. El navegador lo abre ahora.'
      readyNoOpen = 'Agent Hub est\u00e1 listo.'
      noBuild = 'Agent Hub solo funciona en Windows 10 u 11 de 64 bits.'
      offline = 'La descarga no ha funcionado. Comprueba la conexi\u00f3n a internet y vuelve a ejecutar la misma l\u00ednea.'
      notStarted = 'Agent Hub est\u00e1 instalado, pero no ha arrancado. Reinicia el ordenador: arranca al iniciar sesi\u00f3n.'
      noMatch = 'La descarga ha llegado da\u00f1ada, as\u00ed que no se ha instalado nada. Vuelve a ejecutar la misma l\u00ednea.'
      noList = 'La versi\u00f3n publicada no incluye el programa para Windows. Vuelve a probar m\u00e1s tarde.'
      stopped = 'La instalaci\u00f3n se ha detenido: {0}'
      again = 'Vuelve a ejecutar la misma l\u00ednea. Si se detiene otra vez, mira la gu\u00eda de instalaci\u00f3n: https://github.com/guplem/AgentHub/blob/main/docs/install/es.md'
    }
    ca = @{
      title = "Instal\u00b7laci\u00f3 d'Agent Hub"
      downloading = "  S'est\u00e0 baixant Agent Hub..."
      checked = '  [ok] Baixat i comprovat.'
      installed = '  [ok] Instal\u00b7lat a {0}.'
      starting = "  S'est\u00e0 engegant Agent Hub. Pot trigar un minut..."
      ready = "Agent Hub est\u00e0 a punt. El navegador l'obre ara."
      readyNoOpen = 'Agent Hub est\u00e0 a punt.'
      noBuild = 'Agent Hub nom\u00e9s funciona a Windows 10 o 11 de 64 bits.'
      offline = 'La baixada no ha funcionat. Comprova la connexi\u00f3 a internet i torna a executar la mateixa l\u00ednia.'
      notStarted = "Agent Hub est\u00e0 instal\u00b7lat, per\u00f2 no s'ha engegat. Reinicia l'ordinador: s'engega en iniciar sessi\u00f3."
      noMatch = "La baixada ha arribat malmesa, aix\u00ed que no s'ha instal\u00b7lat res. Torna a executar la mateixa l\u00ednia."
      noList = 'La versi\u00f3 publicada no inclou el programa per a Windows. Torna-ho a provar m\u00e9s tard.'
      stopped = "La instal\u00b7laci\u00f3 s'ha aturat: {0}"
      again = "Torna a executar la mateixa l\u00ednia. Si s'atura un altre cop, mira la guia d'instal\u00b7laci\u00f3: https://github.com/guplem/AgentHub/blob/main/docs/install/ca.md"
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

# Copies a file of the release, from a folder or an address.
function Get-AgentHubFile($from, $name, $to) {
  if (Test-Path -LiteralPath $from -PathType Container) {
    Copy-Item -LiteralPath (Join-Path $from $name) -Destination $to
  } else {
    Invoke-WebRequest -UseBasicParsing -Uri "$from/$name" -OutFile $to
  }
}

# The SHA-256 of a file, in lower case. Not Get-FileHash: a PowerShell started from another one can
# inherit a module path that hides it.
function Get-AgentHubHash($path) {
  $stream = [System.IO.File]::OpenRead($path)
  try {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    return ([System.BitConverter]::ToString($sha.ComputeHash($stream)) -replace '-', '').ToLowerInvariant()
  } finally {
    $stream.Dispose()
  }
}

function Install-AgentHub {
  $ErrorActionPreference = 'Stop'
  # The progress bar makes a download in Windows PowerShell 5.1 many times slower.
  $ProgressPreference = 'SilentlyContinue'
  # Windows PowerShell 5.1 can start with no TLS 1.2, and GitHub needs it.
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  $from = if ($env:AGENTHUB_INSTALL_FROM) { $env:AGENTHUB_INSTALL_FROM } else { 'https://github.com/guplem/AgentHub/releases/latest/download' }
  $asset = 'agenthub-windows-x64.exe'
  $folder = Join-Path $env:LOCALAPPDATA 'Programs\AgentHub'
  $target = Join-Path $folder 'agenthub.exe'

  Write-Host ''
  Write-Host (Get-AgentHubText 'title')
  # Windows 11 on an ARM processor runs the x64 program too.
  if (-not [Environment]::Is64BitOperatingSystem) {
    $script:AgentHubNoRetry = $true
    throw (Get-AgentHubText 'noBuild')
  }
  Write-Host (Get-AgentHubText 'downloading')
  $temp = Join-Path ([IO.Path]::GetTempPath()) ('agenthub-install-' + [guid]::NewGuid())
  New-Item -ItemType Directory -Path $temp | Out-Null
  try {
    $sums = Join-Path $temp 'SHA256SUMS'
    $download = Join-Path $temp $asset
    try {
      Get-AgentHubFile $from 'SHA256SUMS' $sums
      Get-AgentHubFile $from $asset $download
    } catch {
      throw (Get-AgentHubText 'offline')
    }
    # A line reads "<hash>  <name>", or "<hash> *<name>" in binary mode.
    $expected = $null
    foreach ($line in Get-Content -LiteralPath $sums -Encoding UTF8) {
      $parts = $line.Trim() -split '\s+'
      if ($parts.Count -ge 2 -and $parts[1].TrimStart('*') -eq $asset) { $expected = $parts[0] }
    }
    if (-not $expected) { throw (Get-AgentHubText 'noList') }
    if ((Get-AgentHubHash $download) -ne $expected.ToLowerInvariant()) { throw (Get-AgentHubText 'noMatch') }
    Write-Host (Get-AgentHubText 'checked')
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    # A running Agent Hub holds its file. Windows cannot overwrite it, but it can rename it. Its
    # supervisor may still run `.old` from the last update: then the old file gets a unique name,
    # which the next update removes (asideName in src/server/platform/self-update.ts).
    if (Test-Path -LiteralPath $target) {
      $aside = "$target.old"
      try { Remove-Item -Force -LiteralPath $aside -ErrorAction Stop } catch [System.Management.Automation.ItemNotFoundException] { } catch {
        $aside = "$target.old-$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())"
      }
      Move-Item -Force -LiteralPath $target -Destination $aside
    }
    Move-Item -LiteralPath $download -Destination $target
  } finally {
    Remove-Item -Recurse -Force -LiteralPath $temp -ErrorAction SilentlyContinue
  }

  # The person can type `agenthub` in a new window. The raw value keeps entries such as
  # %USERPROFILE%\bin as they are.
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
  Write-Host ((Get-AgentHubText 'installed') -f $folder)

  # Agent Hub speaks the language of this window. It picks the port, starts at sign-in, stops an
  # older version and starts the new one. It says itself when a step did not work.
  $env:AGENTHUB_LANG = Get-AgentHubLanguage
  Write-Host (Get-AgentHubText 'starting')
  & $target service install
  if ($LASTEXITCODE -ne 0) { & $target start }
  if ($LASTEXITCODE -ne 0) {
    Write-Host ''
    Write-Host (Get-AgentHubText 'notStarted') -ForegroundColor Yellow
    return
  }
  Write-Host ''
  if ($env:AGENTHUB_INSTALL_NO_OPEN -eq '1') {
    Write-Host (Get-AgentHubText 'readyNoOpen')
    return
  }
  Write-Host (Get-AgentHubText 'ready')
  & $target open | Out-Null
}

try {
  Install-AgentHub
} catch {
  Write-Host ((Get-AgentHubText 'stopped') -f $_.Exception.Message) -ForegroundColor Red
  # On a computer where Agent Hub can never run, another try would not help.
  if (-not $script:AgentHubNoRetry) { Write-Host (Get-AgentHubText 'again') }
}
