#!/bin/sh
# Removes Agent Hub from Linux or from a Mac with one line in a terminal:
#   curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/uninstall.sh | sh
# It stops Agent Hub, removes its start at sign-in and the agenthub program. Then it asks whether to
# delete your settings and chats too. Your agent folders always stay where they are.
# The script comes through a pipe, so the answers come from /dev/tty.
# AGENTHUB_UNINSTALL_YES=1 answers yes to the first question and no to the second, for the CI.
# Same steps and texts as uninstall.ps1. Techniques from Eva's uninstall.sh (MIT).
set -eu

# A Mac keeps its language in its settings, as in install.sh.
lang="en"
mac_language=""
[ "$(uname -s)" != "Darwin" ] || mac_language="$(defaults read -g AppleLanguages 2>/dev/null | sed -n 's/^ *"\{0,1\}\([a-z][a-z]\).*/\1/p' | head -n 1)" || true
for value in "${AGENTHUB_LANG:-}" "$mac_language" "${LC_ALL:-}" "${LC_MESSAGES:-}" "${LANG:-}"; do
  if [ -n "$value" ]; then
    case "$value" in
      es*) lang="es" ;;
      ca*) lang="ca" ;;
    esac
    break
  fi
done

text() {
  case "$lang.$1" in
    en.title) msg='This removes Agent Hub. The folders of your agents always stay.' ;;
    en.askRemove) msg='Remove Agent Hub from this computer? (y/n)' ;;
    en.askData) msg='Also delete your Agent Hub settings and chats, and its daily copies on this computer? Your agent folders stay where they are. (y/n)' ;;
    en.kept) msg='Nothing was removed.' ;;
    en.stopping) msg='Stopping Agent Hub...' ;;
    en.removing) msg='Removing the Agent Hub program...' ;;
    en.removedProgram) msg='Agent Hub program removed.' ;;
    en.removedData) msg='Settings and chats deleted.' ;;
    en.keptData) msg='Your settings and chats stay.' ;;
    en.done) msg='Agent Hub is removed.' ;;
    en.noTerminal) msg='The uninstall needs a terminal to ask its questions. Open a terminal and run the same line again.' ;;
    en.stopped) msg='The uninstall stopped: {0}' ;;
    en.incomplete) msg='Agent Hub could not be removed completely. Restart the computer, then run the same line again.' ;;
    en.dataHeld) msg='Some of your settings could not be deleted. Restart the computer, then run the same line again.' ;;
    en.again) msg='Run the same line again. If it stops again, see the uninstall guide: https://github.com/guplem/AgentHub/blob/main/docs/install/en.md' ;;
    es.title) msg='Esto quita Agent Hub. Las carpetas de tus agentes se quedan siempre.' ;;
    es.askRemove) msg='¿Quitar Agent Hub de este ordenador? (s/n)' ;;
    es.askData) msg='¿Borrar también tus ajustes y chats de Agent Hub, y sus copias diarias en este ordenador? Tus carpetas de agentes se quedan donde están. (s/n)' ;;
    es.kept) msg='No se ha quitado nada.' ;;
    es.stopping) msg='Deteniendo Agent Hub...' ;;
    es.removing) msg='Quitando el programa de Agent Hub...' ;;
    es.removedProgram) msg='Programa de Agent Hub quitado.' ;;
    es.removedData) msg='Ajustes y chats borrados.' ;;
    es.keptData) msg='Tus ajustes y chats se quedan.' ;;
    es.done) msg='Agent Hub se ha quitado.' ;;
    es.noTerminal) msg='La desinstalación necesita una terminal para hacer sus preguntas. Abre una terminal y vuelve a ejecutar la misma línea.' ;;
    es.stopped) msg='La desinstalación se ha detenido: {0}' ;;
    es.incomplete) msg='Agent Hub no se ha podido quitar del todo. Reinicia el ordenador y vuelve a ejecutar la misma línea.' ;;
    es.dataHeld) msg='No se han podido borrar algunos de tus ajustes. Reinicia el ordenador y vuelve a ejecutar la misma línea.' ;;
    es.again) msg='Vuelve a ejecutar la misma línea. Si se detiene otra vez, mira la guía: https://github.com/guplem/AgentHub/blob/main/docs/install/es.md' ;;
    ca.title) msg='Això treu Agent Hub. Les carpetes dels teus agents es queden sempre.' ;;
    ca.askRemove) msg="Vols treure Agent Hub d'aquest ordinador? (s/n)" ;;
    ca.askData) msg="Vols esborrar també la teva configuració i els teus xats d'Agent Hub, i les seves còpies diàries en aquest ordinador? Les teves carpetes d'agents es queden on són. (s/n)" ;;
    ca.kept) msg="No s'ha tret res." ;;
    ca.stopping) msg="S'està aturant Agent Hub..." ;;
    ca.removing) msg="S'està traient el programa d'Agent Hub..." ;;
    ca.removedProgram) msg="Programa d'Agent Hub tret." ;;
    ca.removedData) msg='Ajustos i xats esborrats.' ;;
    ca.keptData) msg='Els teus ajustos i xats es queden.' ;;
    ca.done) msg="Agent Hub s'ha tret." ;;
    ca.noTerminal) msg="La desinstal·lació necessita un terminal per fer les seves preguntes. Obre un terminal i torna a executar la mateixa línia." ;;
    ca.stopped) msg="La desinstal·lació s'ha aturat: {0}" ;;
    ca.incomplete) msg="No s'ha pogut treure Agent Hub del tot. Reinicia l'ordinador i torna a executar la mateixa línia." ;;
    ca.dataHeld) msg="No s'han pogut esborrar alguns dels teus ajustos. Reinicia l'ordinador i torna a executar la mateixa línia." ;;
    ca.again) msg="Torna a executar la mateixa línia. Si s'atura un altre cop, mira la guia: https://github.com/guplem/AgentHub/blob/main/docs/install/ca.md" ;;
    *) msg="$1" ;;
  esac
  case "$msg" in
    *'{0}'*) printf '%s%s%s\n' "${msg%%\{0\}*}" "${2:-}" "${msg#*\{0\}}" ;;
    *) printf '%s\n' "$msg" ;;
  esac
}

# Colours and drawings, as in install.sh. An output that is no terminal, or NO_COLOR, gets plain lines.
escape="$(printf '\033')"
off="" teal="" green="" amber="" white="" tick="[ok]" drawings=0
if [ -t 1 ] && [ -z "${NO_COLOR:-}" ] && [ "${TERM:-dumb}" != "dumb" ]; then
  off="${escape}[0m" teal="${escape}[36m" green="${escape}[32m" amber="${escape}[33m" white="${escape}[1;37;46m"
  case "${COLORTERM:-}" in
    truecolor | 24bit)
      teal="${escape}[38;2;18;165;148m" green="${escape}[38;2;46;168;106m" amber="${escape}[38;2;208;138;30m"
      white="${escape}[1;38;2;255;255;255;48;2;18;165;148m"
      ;;
  esac
  case "$TERM:${LC_ALL:-${LC_CTYPE:-${LANG:-}}}" in
    linux:*) ;;
    *:*[Uu][Tt][Ff]8* | *:*[Uu][Tt][Ff]-8*) drawings=1 tick=" ✓ " ;;
  esac
fi

opening() {
  printf '\n'
  if [ "$drawings" = "1" ]; then
    printf '   %s\n' "${teal}▄▄▄▄▄▄▄▄▄$off"
    printf '   %s   Agent Hub\n' "$white  • • •  $off"
    printf '   %s\n' "${teal}▀▀█▀▀▀▀▀▀$off"
  else
    printf '   %s\n' "${teal}Agent Hub$off"
  fi
  printf '\n   %s\n\n' "$(text title)"
}

# Prints a text with a margin, in the colour $2.
say() {
  printf '   %s%s%s\n' "${2:-}" "$(text "$1")" "$off"
}

tell_done() {
  printf '   %s%s%s %s\n' "$green" "$tick" "$off" "$(text "$1")"
}

fail() {
  printf '\n   %s%s%s\n   %s\n' "$amber" "$(text stopped "$1")" "$off" "$(text again)" >&2
  exit 1
}

bin_folder="$HOME/.local/bin"
target="$bin_folder/agenthub"
data_home="${AGENTHUB_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/agenthub}"
AGENTHUB_LANG="$lang"
export AGENTHUB_LANG

# True for a yes in the three languages. The question goes to stderr.
confirm() {
  if [ "${AGENTHUB_UNINSTALL_YES:-}" = "1" ]; then
    [ "$2" = "first" ]
    return
  fi
  printf '   %s ' "$(text "$1")" >&2
  answer=""
  IFS= read -r answer </dev/tty || true
  case "$answer" in
    y | Y | yes | Yes | YES | s | S | si | Si | SI | sí | Sí | SÍ) return 0 ;;
    *) return 1 ;;
  esac
}

main() {
  if [ "${AGENTHUB_UNINSTALL_YES:-}" != "1" ] && ! (exec </dev/tty) 2>/dev/null; then
    fail "$(text noTerminal)"
  fi
  opening
  if ! confirm askRemove first; then
    say kept
    return 0
  fi
  service_ok=1
  if [ -x "$target" ]; then
    say stopping
    "$target" stop </dev/null >/dev/null 2>&1 || true
    # It also removes the start at sign-in.
    "$target" service remove </dev/null >/dev/null 2>&1 || service_ok=0
  fi
  say removing
  # The file can stay in use for a few seconds after Agent Hub stops, so this tries for about 20 seconds.
  tries=0
  while :; do
    rm -f "$target" "$target".old* "$target".new-* 2>/dev/null || true
    [ ! -e "$target" ] && break
    tries=$((tries + 1))
    [ "$tries" -lt 20 ] || break
    sleep 1
  done
  if [ -e "$target" ] || [ "$service_ok" != "1" ]; then
    printf '\n'
    say incomplete "$amber" >&2
    return 1
  fi
  tell_done removedProgram
  if confirm askData second; then
    if ! rm -rf "$data_home" 2>/dev/null || [ -e "$data_home" ]; then
      printf '\n'
      say dataHeld "$amber" >&2
      return 1
    fi
    tell_done removedData
  else
    say keptData
  fi
  printf '\n'
  say "done" "$green"
  printf '\n'
}

main "$@"
