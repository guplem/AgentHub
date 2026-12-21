#!/bin/sh
# Removes Agent Hub from Linux with one line in a terminal:
#   curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/uninstall.sh | sh
# It stops Agent Hub, removes its start at sign-in and the agenthub program. Then it asks whether to
# delete your settings and chats too. Your agent folders always stay where they are.
# The script comes through a pipe, so the answers come from /dev/tty.
# AGENTHUB_UNINSTALL_YES=1 answers yes to the first question and no to the second, for the CI.
# Same steps and texts as uninstall.ps1. Techniques from Eva's uninstall.sh (MIT).
set -eu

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

text() {
  case "$lang.$1" in
    en.title) msg='Agent Hub uninstall' ;;
    en.askRemove) msg='Remove Agent Hub from this computer? (y/n)' ;;
    en.askData) msg='Also delete your Agent Hub settings and chats? Your agent folders stay where they are. (y/n)' ;;
    en.kept) msg='  Nothing was removed.' ;;
    en.stopping) msg='  Stopping Agent Hub...' ;;
    en.removing) msg='  Removing the Agent Hub program...' ;;
    en.removedProgram) msg='  [ok] Agent Hub program removed.' ;;
    en.removedData) msg='  [ok] Settings and chats deleted.' ;;
    en.keptData) msg='  Your settings and chats stay.' ;;
    en.done) msg='Agent Hub is removed.' ;;
    en.noTerminal) msg='The uninstall needs a terminal to ask its questions. Open a terminal and run the same line again.' ;;
    en.stopped) msg='The uninstall stopped: {0}' ;;
    en.incomplete) msg='Agent Hub could not be removed completely. Restart the computer, then run the same line again.' ;;
    en.dataHeld) msg='Some of your settings could not be deleted. Restart the computer, then run the same line again.' ;;
    en.again) msg='Run the same line again. If it stops again, see the uninstall guide: https://github.com/guplem/AgentHub/blob/main/docs/install/en.md' ;;
    es.title) msg='Desinstalación de Agent Hub' ;;
    es.askRemove) msg='¿Quitar Agent Hub de este ordenador? (s/n)' ;;
    es.askData) msg='¿Borrar también tus ajustes y chats de Agent Hub? Tus carpetas de agentes se quedan donde están. (s/n)' ;;
    es.kept) msg='  No se ha quitado nada.' ;;
    es.stopping) msg='  Deteniendo Agent Hub...' ;;
    es.removing) msg='  Quitando el programa de Agent Hub...' ;;
    es.removedProgram) msg='  [ok] Programa de Agent Hub quitado.' ;;
    es.removedData) msg='  [ok] Ajustes y chats borrados.' ;;
    es.keptData) msg='  Tus ajustes y chats se quedan.' ;;
    es.done) msg='Agent Hub se ha quitado.' ;;
    es.noTerminal) msg='La desinstalación necesita una terminal para hacer sus preguntas. Abre una terminal y vuelve a ejecutar la misma línea.' ;;
    es.stopped) msg='La desinstalación se ha detenido: {0}' ;;
    es.incomplete) msg='Agent Hub no se ha podido quitar del todo. Reinicia el ordenador y vuelve a ejecutar la misma línea.' ;;
    es.dataHeld) msg='No se han podido borrar algunos de tus ajustes. Reinicia el ordenador y vuelve a ejecutar la misma línea.' ;;
    es.again) msg='Vuelve a ejecutar la misma línea. Si se detiene otra vez, mira la guía: https://github.com/guplem/AgentHub/blob/main/docs/install/es.md' ;;
    ca.title) msg="Desinstal·lació d'Agent Hub" ;;
    ca.askRemove) msg="Vols treure Agent Hub d'aquest ordinador? (s/n)" ;;
    ca.askData) msg="Vols esborrar també els teus ajustos i xats d'Agent Hub? Les teves carpetes d'agents es queden on són. (s/n)" ;;
    ca.kept) msg="  No s'ha tret res." ;;
    ca.stopping) msg="  S'està aturant Agent Hub..." ;;
    ca.removing) msg="  S'està traient el programa d'Agent Hub..." ;;
    ca.removedProgram) msg="  [ok] Programa d'Agent Hub tret." ;;
    ca.removedData) msg='  [ok] Ajustos i xats esborrats.' ;;
    ca.keptData) msg='  Els teus ajustos i xats es queden.' ;;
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

say() {
  text "$@"
}

fail() {
  text stopped "$1" >&2
  text again >&2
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
  text "$1" >&2
  printf '  > ' >&2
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
  say ""
  say title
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
    say ""
    text incomplete >&2
    return 1
  fi
  say removedProgram
  if confirm askData second; then
    if ! rm -rf "$data_home" 2>/dev/null || [ -e "$data_home" ]; then
      say ""
      text dataHeld >&2
      return 1
    fi
    say removedData
  else
    say keptData
  fi
  say done
}

main "$@"
