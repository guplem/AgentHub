#!/bin/sh
# Installs Agent Hub on Linux with one line in a terminal, with no sudo and no packages:
#   curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/install.sh | sh
# It downloads Agent Hub from the latest release, checks the download against SHA256SUMS, puts it in
# ~/.local/bin, makes Agent Hub start at sign-in, starts it and opens the page. Running it again
# updates Agent Hub and keeps the data.
# AGENTHUB_INSTALL_FROM takes another place (a folder or an address), AGENTHUB_INSTALL_NO_OPEN=1
# opens no browser. The CI uses both (scripts/smoke-install.ts).
# Same steps and texts as install.ps1. Techniques from Eva's install.sh (MIT).
set -eu

# The language of the system: es, ca or en.
lang="en"
for value in "${LC_ALL:-}" "${LC_MESSAGES:-}" "${LANG:-}"; do
  if [ -n "$value" ]; then
    case "$value" in
      es*) lang="es" ;;
      ca*) lang="ca" ;;
    esac
    break
  fi
done

# Prints a text. $2 fills the {0} of a text.
text() {
  case "$lang.$1" in
    en.title) msg='Agent Hub install' ;;
    en.downloading) msg='  Downloading Agent Hub...' ;;
    en.checked) msg='  [ok] Downloaded and checked.' ;;
    en.installed) msg='  [ok] Installed in {0}.' ;;
    en.starting) msg='  Starting Agent Hub. This can take a minute...' ;;
    en.ready) msg='Agent Hub is ready. Your browser opens it now.' ;;
    en.readyNoOpen) msg='Agent Hub is ready.' ;;
    en.noBuild) msg='Agent Hub runs only on 64-bit Linux with an Intel, AMD or ARM processor.' ;;
    en.noStart) msg='Agent Hub is installed, but it did not start. Restart the computer, or run: agenthub start' ;;
    en.noDownload) msg='The download did not work. Check the internet connection, then run the same line again.' ;;
    en.noSum) msg='The check needs sha256sum or shasum, and this computer has neither. See the install guide: https://github.com/guplem/AgentHub/blob/main/docs/install/en.md' ;;
    en.noMatch) msg='The download was damaged, so nothing was installed. Run the same line again.' ;;
    en.noList) msg='The release lists no Linux program. Try again later.' ;;
    en.noTool) msg='The download needs curl or wget, and the check needs sha256sum or shasum.' ;;
    en.stopped) msg='The install stopped: {0}' ;;
    en.again) msg='Run the same line again. If it stops again, see the install guide: https://github.com/guplem/AgentHub/blob/main/docs/install/en.md' ;;
    en.path) msg='To use agenthub in this terminal, run: export PATH="$HOME/.local/bin:$PATH"' ;;
    es.title) msg='Instalación de Agent Hub' ;;
    es.downloading) msg='  Descargando Agent Hub...' ;;
    es.checked) msg='  [ok] Descargado y comprobado.' ;;
    es.installed) msg='  [ok] Instalado en {0}.' ;;
    es.starting) msg='  Arrancando Agent Hub. Puede tardar un minuto...' ;;
    es.ready) msg='Agent Hub está listo. El navegador lo abre ahora.' ;;
    es.readyNoOpen) msg='Agent Hub está listo.' ;;
    es.noBuild) msg='Agent Hub solo funciona en Linux de 64 bits con un procesador Intel, AMD o ARM.' ;;
    es.noStart) msg='Agent Hub está instalado, pero no ha arrancado. Reinicia el ordenador, o ejecuta: agenthub start' ;;
    es.noDownload) msg='La descarga no ha funcionado. Revisa la conexión a internet y vuelve a ejecutar la misma línea.' ;;
    es.noSum) msg='La comprobación necesita sha256sum o shasum, y este ordenador no tiene ninguno. Mira la guía de instalación: https://github.com/guplem/AgentHub/blob/main/docs/install/es.md' ;;
    es.noMatch) msg='La descarga ha llegado dañada, así que no se ha instalado nada. Vuelve a ejecutar la misma línea.' ;;
    es.noList) msg='La versión publicada no incluye el programa para Linux. Vuelve a probar más tarde.' ;;
    es.noTool) msg='La descarga necesita curl o wget, y la comprobación necesita sha256sum o shasum.' ;;
    es.stopped) msg='La instalación se ha detenido: {0}' ;;
    es.again) msg='Vuelve a ejecutar la misma línea. Si se detiene otra vez, mira la guía de instalación: https://github.com/guplem/AgentHub/blob/main/docs/install/es.md' ;;
    es.path) msg='Para usar agenthub en esta terminal, ejecuta: export PATH="$HOME/.local/bin:$PATH"' ;;
    ca.title) msg="Instal·lació d'Agent Hub" ;;
    ca.downloading) msg="  S'està baixant Agent Hub..." ;;
    ca.checked) msg='  [ok] Baixat i comprovat.' ;;
    ca.installed) msg='  [ok] Instal·lat a {0}.' ;;
    ca.starting) msg="  S'està engegant Agent Hub. Pot trigar un minut..." ;;
    ca.ready) msg="Agent Hub està a punt. El navegador l'obre ara." ;;
    ca.readyNoOpen) msg='Agent Hub està a punt.' ;;
    ca.noBuild) msg='Agent Hub només funciona a Linux de 64 bits amb un processador Intel, AMD o ARM.' ;;
    ca.noStart) msg="Agent Hub està instal·lat, però no s'ha engegat. Reinicia l'ordinador, o executa: agenthub start" ;;
    ca.noDownload) msg="La baixada no ha funcionat. Revisa la connexió a internet i torna a executar la mateixa línia." ;;
    ca.noSum) msg='La comprovació necessita sha256sum o shasum, i aquest ordinador no en té cap. Mira la guia d'"'"'instal·lació: https://github.com/guplem/AgentHub/blob/main/docs/install/ca.md' ;;
    ca.noMatch) msg="La baixada ha arribat malmesa, així que no s'ha instal·lat res. Torna a executar la mateixa línia." ;;
    ca.noList) msg='La versió publicada no inclou el programa per a Linux. Torna-ho a provar més tard.' ;;
    ca.noTool) msg='La baixada necessita curl o wget, i la comprovació necessita sha256sum o shasum.' ;;
    ca.stopped) msg="La instal·lació s'ha aturat: {0}" ;;
    ca.again) msg="Torna a executar la mateixa línia. Si s'atura un altre cop, mira la guia d'instal·lació: https://github.com/guplem/AgentHub/blob/main/docs/install/ca.md" ;;
    ca.path) msg='Per usar agenthub en aquest terminal, executa: export PATH="$HOME/.local/bin:$PATH"' ;;
    *) msg="$1" ;;
  esac
  # The text before {0}, then the value, then the text after it.
  case "$msg" in
    *'{0}'*) printf '%s%s%s\n' "${msg%%\{0\}*}" "${2:-}" "${msg#*\{0\}}" ;;
    *) printf '%s\n' "$msg" ;;
  esac
}

say() {
  text "$@"
}

fail() {
  text stopped "$1" >&2
  text again >&2
  exit 1
}

# For a problem that running the line again cannot fix.
fail_plain() {
  printf '%s\n' "$1" >&2
  exit 1
}

from="${AGENTHUB_INSTALL_FROM:-https://github.com/guplem/AgentHub/releases/latest/download}"
bin_folder="$HOME/.local/bin"
target="$bin_folder/agenthub"

asset_name() {
  [ "$(uname -s)" = "Linux" ] || fail_plain "$(text noBuild)"
  case "$(uname -m)" in
    x86_64 | amd64) echo "agenthub-linux-x64" ;;
    aarch64 | arm64) echo "agenthub-linux-arm64" ;;
    *) fail_plain "$(text noBuild)" ;;
  esac
}

# Copies a file of the release, from a folder or an address.
get_file() {
  if [ -d "$from" ]; then
    cp "$from/$1" "$2" || fail_plain "$(text noDownload)"
  elif command -v curl >/dev/null 2>&1; then
    curl -fsSL -o "$2" "$from/$1" || fail_plain "$(text noDownload)"
  elif command -v wget >/dev/null 2>&1; then
    wget -q -O "$2" "$from/$1" || fail_plain "$(text noDownload)"
  else
    fail "$(text noTool)"
  fi
}

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d ' ' -f 1
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | cut -d ' ' -f 1
  else
    fail "$(text noTool)"
  fi
}

main() {
  say ""
  say title
  asset="$(asset_name)"
  if ! command -v sha256sum >/dev/null 2>&1 && ! command -v shasum >/dev/null 2>&1; then
    fail_plain "$(text noSum)"
  fi
  say downloading
  temp="$(mktemp -d)"
  trap 'rm -rf "$temp"' EXIT
  get_file SHA256SUMS "$temp/SHA256SUMS"
  get_file "$asset" "$temp/$asset"
  # A line reads "<hash>  <name>", or "<hash> *<name>" in binary mode.
  expected="$(awk -v name="$asset" '{ file = $2; sub(/^\*/, "", file); if (file == name) print $1 }' "$temp/SHA256SUMS")"
  [ -n "$expected" ] || fail "$(text noList)"
  [ "$(sha256_of "$temp/$asset")" = "$expected" ] || fail "$(text noMatch)"
  say checked
  mkdir -p "$bin_folder"
  # A running Agent Hub keeps its old file open: a rename swaps the file in one step. The temp
  # name sits in the same folder, so the move is a rename on one file system.
  staged="$target.new-$$"
  cp "$temp/$asset" "$staged"
  chmod 755 "$staged"
  mv -f "$staged" "$target"
  say installed "$bin_folder"

  # Agent Hub speaks the language of this terminal. It picks the port, starts at sign-in, stops an
  # older version and starts the new one. It says itself when a step did not work.
  AGENTHUB_LANG="$lang"
  export AGENTHUB_LANG
  say starting
  if ! "$target" service install && ! "$target" start; then
    say ""
    text noStart >&2
    exit 1
  fi
  say ""
  case ":$PATH:" in
    *":$bin_folder:"*) ;;
    *) say path ;;
  esac
  if [ "${AGENTHUB_INSTALL_NO_OPEN:-}" = "1" ]; then
    say readyNoOpen
    return 0
  fi
  say ready
  "$target" open >/dev/null 2>&1 || true
}

main "$@"
