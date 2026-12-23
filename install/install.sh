#!/bin/sh
# Installs Agent Hub on Linux or on a Mac with one line in a terminal, with no sudo and no packages:
#   curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/install.sh | sh
#
# What it does, in order:
#   1. It downloads Agent Hub from the latest release on GitHub.
#   2. It checks the download against SHA256SUMS, the list of the release.
#   3. It puts it in ~/.local/bin.
#   4. It makes Agent Hub start when you sign in, starts it and opens its page.
# Running it again updates Agent Hub and keeps the data.
#
# For tests (scripts/smoke-install.ts, test/unit/install/): AGENTHUB_INSTALL_FROM takes another place
# (a folder or an address), AGENTHUB_INSTALL_NO_OPEN=1 opens no browser, AGENTHUB_LANG=en|es|ca
# picks the language. NO_COLOR, or an output that is no terminal, gives plain lines.
# Same steps and texts as install.ps1. Techniques from Eva's install.sh (MIT).
set -eu

# --- Texts -----------------------------------------------------------------------------------------

mac=0
[ "$(uname -s)" != "Darwin" ] || mac=1

# The language of the system: es, ca or en. A Mac keeps it in its settings, and the Terminal may say
# another one: `defaults` prints a list with the first choice first, such as "ca-ES".
lang="en"
mac_language=""
[ "$mac" != "1" ] || mac_language="$(defaults read -g AppleLanguages 2>/dev/null | sed -n 's/^ *"\{0,1\}\([a-z][a-z]\).*/\1/p' | head -n 1)" || true
for value in "${AGENTHUB_LANG:-}" "$mac_language" "${LC_ALL:-}" "${LC_MESSAGES:-}" "${LANG:-}"; do
  if [ -n "$value" ]; then
    case "$value" in
      es*) lang="es" ;;
      ca*) lang="ca" ;;
    esac
    break
  fi
done

# Prints a text. `\n` in a text starts a new line.
text() {
  case "$lang.$1" in
    en.hello) msg='Hello! This puts Agent Hub on your computer.' ;;
    en.helloAgain) msg='Hello again! This brings your Agent Hub up to date.\nYour agents and your chats stay as they are.' ;;
    en.calm) msg='It takes a minute or two. You only have to wait, with this window open.\nYou do not need an administrator password.' ;;
    en.downloading) msg='Downloading' ;;
    en.downloaded) msg='Downloaded' ;;
    en.amount) msg='{0}%   {1} of {2} MB' ;;
    en.checking) msg='Checking that it is the original' ;;
    en.checked) msg='Checked: it is the original, with no changes' ;;
    en.placing) msg='Saving it on your computer' ;;
    en.placed) msg='Saved on your computer' ;;
    en.starting) msg='Starting it. The first time can take a minute' ;;
    en.started) msg='Started' ;;
    en.ready) msg='Agent Hub is ready!' ;;
    en.opens) msg='It opens in your browser now.\nWhen you see it, you can close this window.' ;;
    en.address) msg='If the browser does not open, type this address in it.\nIt works only on this computer:' ;;
    en.addressOnly) msg='Type this address in the browser of this computer:' ;;
    en.next) msg='From now on, it starts by itself when you sign in to this computer.' ;;
    en.nextByHand) msg='It could not be set to start with the computer.\nYou can turn that on in Agent Hub, in Settings.' ;;
    en.notDone) msg='This step did not finish' ;;
    en.cancelled) msg='You stopped the install. To start again, copy the line from the web page and paste it here.' ;;
    en.problem) msg='The install did not finish, but your computer is fine.' ;;
    en.offline) msg='The download did not work. The internet may be off or weak, or something blocks it.' ;;
    en.offlineDo) msg='Check the internet. Then copy the line from the web page, paste it here and press Enter.' ;;
    en.cutOff) msg='The download stopped before the end.' ;;
    en.cutOffDo) msg='Check the internet. Then copy the line from the web page, paste it here and press Enter.' ;;
    en.away) msg='The place that keeps Agent Hub does not answer well right now. It is not your computer.' ;;
    en.awayDo) msg='Wait a few minutes. Then copy the line from the web page, paste it here and press Enter.' ;;
    en.damaged) msg='The file did not arrive well. It was thrown away, and nothing was installed.' ;;
    en.damagedDo) msg='Copy the line from the web page again, paste it here and press Enter.' ;;
    en.diskFull) msg='There is no room left on the disk of this computer.' ;;
    en.diskFullDo) msg='Empty the recycle bin, or delete something big. Then copy the line from the web page, paste it here and press Enter.' ;;
    en.noBuild) msg='Agent Hub needs 64-bit Linux with an Intel, AMD or ARM processor, and this computer has another one.' ;;
    en.oldMac) msg='Agent Hub needs macOS 13 or newer, and this Mac has an older one.' ;;
    en.noMacFile) msg='The newest version of Agent Hub has no file for Mac yet. It is not your computer.' ;;
    en.noMacFileDo) msg='Try again in a few days: copy the line from the web page, paste it here and press Return.' ;;
    en.macOpen) msg='To open it another day, press Command and Space, type Agent Hub and press Return.' ;;
    en.macBackground) msg='Your Mac may say that it added agenthub in the background.\nThat is Agent Hub: leave it on.' ;;
    en.macFolders) msg='Your Mac may also ask if agenthub can open your folders.\nPress Allow: your agents live there.' ;;
    en.diskFullMac) msg='Empty the Trash, or delete something big. Then copy the line from the web page, paste it here and press Return.' ;;
    en.notStarted) msg='Agent Hub is installed, but it did not start.' ;;
    en.notStartedDo) msg='Restart the computer. Then copy the line from the web page, paste it here and press Enter.' ;;
    en.portTaken) msg='Agent Hub is installed, but another program uses its address.' ;;
    en.portTakenDo) msg='Close that program, or write this here: ~/.local/bin/agenthub port next' ;;
    en.stillOpen) msg='Agent Hub is open, and it has to close first.' ;;
    en.stillOpenDo) msg='Restart the computer. Then copy the line from the web page, paste it here and press Enter.' ;;
    en.noLinger) msg='It stops when you sign out of this computer.' ;;
    en.other) msg='Something unexpected happened.' ;;
    en.otherDo) msg='Copy the line from the web page again, paste it here and press Enter.' ;;
    en.guide) msg='If it happens again, this page helps you:' ;;
    en.detail) msg='If you ask for help, show this too: {0}' ;;
    en.noTool) msg='This computer lacks a small tool that the install needs.' ;;
    en.noToolDo) msg='Install curl and sha256sum with the program store of your system. Then copy the line from the web page, paste it here and press Enter.' ;;

    es.hello) msg='¡Hola! Vamos a poner Agent Hub en tu ordenador.' ;;
    es.helloAgain) msg='¡Hola de nuevo! Vamos a poner al día tu Agent Hub.\nTus agentes y tus chats se quedan como están.' ;;
    es.calm) msg='Tarda uno o dos minutos. Espera, y no cierres esta ventana.\nNo hace falta la contraseña de administrador.' ;;
    es.downloading) msg='Descargando' ;;
    es.downloaded) msg='Descargado' ;;
    es.amount) msg='{0} %   {1} de {2} MB' ;;
    es.checking) msg='Comprobando que es el original' ;;
    es.checked) msg='Comprobado: es el original, sin cambios' ;;
    es.placing) msg='Guardándolo en tu ordenador' ;;
    es.placed) msg='Guardado en tu ordenador' ;;
    es.starting) msg='Poniéndolo en marcha. La primera vez puede tardar un minuto' ;;
    es.started) msg='En marcha' ;;
    es.ready) msg='¡Agent Hub está listo!' ;;
    es.opens) msg='Ahora se abre en tu navegador.\nCuando lo veas, ya puedes cerrar esta ventana.' ;;
    es.address) msg='Si el navegador no se abre, ábrelo y escribe esta dirección.\nSolo funciona en este ordenador:' ;;
    es.addressOnly) msg='Escribe esta dirección en el navegador de este ordenador:' ;;
    es.next) msg='A partir de ahora arranca solo al iniciar sesión en este ordenador.' ;;
    es.nextByHand) msg='No se ha podido hacer que arranque con el ordenador.\nPuedes activarlo en Agent Hub, en Ajustes.' ;;
    es.notDone) msg='Este paso no ha terminado' ;;
    es.cancelled) msg='Has parado la instalación. Para empezar otra vez, copia la línea de la página web y pégala aquí.' ;;
    es.problem) msg='La instalación no ha terminado, pero tu ordenador está bien.' ;;
    es.offline) msg='No se ha podido descargar. Puede que internet falle, o que algo lo bloquee.' ;;
    es.offlineDo) msg='Comprueba tu conexión a internet. Luego copia la línea de la página web, pégala aquí y pulsa Intro.' ;;
    es.cutOff) msg='La descarga se ha cortado antes de terminar.' ;;
    es.cutOffDo) msg='Comprueba tu conexión a internet. Luego copia la línea de la página web, pégala aquí y pulsa Intro.' ;;
    es.away) msg='El lugar donde se guarda Agent Hub no responde bien ahora mismo. No es cosa de tu ordenador.' ;;
    es.awayDo) msg='Espera unos minutos. Luego copia la línea de la página web, pégala aquí y pulsa Intro.' ;;
    es.damaged) msg='El archivo no ha llegado bien. Se ha descartado y no se ha instalado nada.' ;;
    es.damagedDo) msg='Copia otra vez la línea de la página web, pégala aquí y pulsa Intro.' ;;
    es.diskFull) msg='No queda espacio en el disco de este ordenador.' ;;
    es.diskFullDo) msg='Vacía la papelera o borra algo grande. Luego copia la línea de la página web, pégala aquí y pulsa Intro.' ;;
    es.noBuild) msg='Agent Hub necesita Linux de 64 bits con un procesador Intel, AMD o ARM, y este ordenador tiene otro.' ;;
    es.oldMac) msg='Agent Hub necesita macOS 13 o más nuevo, y este Mac tiene uno anterior.' ;;
    es.noMacFile) msg='La última versión de Agent Hub todavía no tiene archivo para Mac. No es cosa de tu ordenador.' ;;
    es.noMacFileDo) msg='Vuelve a intentarlo dentro de unos días: copia la línea de la página web, pégala aquí y pulsa Intro.' ;;
    es.macOpen) msg='Para abrirlo otro día, pulsa Comando y Espacio, escribe Agent Hub y pulsa Intro.' ;;
    es.macBackground) msg='Puede que tu Mac avise de que ha añadido agenthub en segundo plano.\nEs Agent Hub: déjalo activado.' ;;
    es.macFolders) msg='También puede preguntar si agenthub puede abrir tus carpetas.\nPulsa Permitir: ahí viven tus agentes.' ;;
    es.diskFullMac) msg='Vacía la papelera o borra algo grande. Luego copia la línea de la página web, pégala aquí y pulsa Intro.' ;;
    es.notStarted) msg='Agent Hub está instalado, pero no ha arrancado.' ;;
    es.notStartedDo) msg='Reinicia el ordenador. Luego copia la línea de la página web, pégala aquí y pulsa Intro.' ;;
    es.portTaken) msg='Agent Hub está instalado, pero otro programa usa su dirección.' ;;
    es.portTakenDo) msg='Cierra ese programa, o escribe esto aquí: ~/.local/bin/agenthub port next' ;;
    es.stillOpen) msg='Agent Hub está abierto, y antes hay que cerrarlo.' ;;
    es.stillOpenDo) msg='Reinicia el ordenador. Luego copia la línea de la página web, pégala aquí y pulsa Intro.' ;;
    es.noLinger) msg='Se para cuando cierras la sesión de este ordenador.' ;;
    es.other) msg='Ha pasado algo inesperado.' ;;
    es.otherDo) msg='Copia otra vez la línea de la página web, pégala aquí y pulsa Intro.' ;;
    es.guide) msg='Si vuelve a pasar, esta página te ayuda:' ;;
    es.detail) msg='Si pides ayuda, enseña también esto: {0}' ;;
    es.noTool) msg='A este ordenador le falta una pequeña herramienta que la instalación necesita.' ;;
    es.noToolDo) msg='Instala curl y sha256sum con la tienda de programas de tu sistema. Luego copia la línea de la página web, pégala aquí y pulsa Intro.' ;;

    ca.hello) msg='Hola! Posarem Agent Hub al teu ordinador.' ;;
    ca.helloAgain) msg='Hola de nou! Posarem al dia el teu Agent Hub.\nEls teus agents i els teus xats es queden com estan.' ;;
    ca.calm) msg="Triga un o dos minuts. Espera, i no tanquis aquesta finestra.\nNo cal la contrasenya d'administrador." ;;
    ca.downloading) msg='Baixant' ;;
    ca.downloaded) msg='Baixat' ;;
    ca.amount) msg='{0} %   {1} de {2} MB' ;;
    ca.checking) msg="Comprovant que és l'original" ;;
    ca.checked) msg="Comprovat: és l'original, sense canvis" ;;
    ca.placing) msg='Desant-lo al teu ordinador' ;;
    ca.placed) msg='Desat al teu ordinador' ;;
    ca.starting) msg='Posant-lo en marxa. La primera vegada pot trigar un minut' ;;
    ca.started) msg='En marxa' ;;
    ca.ready) msg='Agent Hub ja està a punt!' ;;
    ca.opens) msg="Ara s'obre al teu navegador.\nQuan el vegis, ja pots tancar aquesta finestra." ;;
    ca.address) msg="Si el navegador no s'obre, obre'l i escriu-hi aquesta adreça.\nNomés funciona en aquest ordinador:" ;;
    ca.addressOnly) msg="Escriu aquesta adreça al navegador d'aquest ordinador:" ;;
    ca.next) msg="A partir d'ara s'engega sol en iniciar sessió en aquest ordinador." ;;
    ca.nextByHand) msg="No s'ha pogut fer que s'engegui amb l'ordinador.\nHo pots activar a Agent Hub, a Configuració." ;;
    ca.notDone) msg="Aquest pas no s'ha acabat" ;;
    ca.cancelled) msg='Has aturat la instal·lació. Per tornar a començar, copia la línia de la pàgina web i enganxa-la aquí.' ;;
    ca.problem) msg="La instal·lació no s'ha acabat, però el teu ordinador està bé." ;;
    ca.offline) msg="No s'ha pogut baixar. Potser internet falla, o alguna cosa ho bloqueja." ;;
    ca.offlineDo) msg='Comprova la connexió a internet. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn.' ;;
    ca.cutOff) msg="La baixada s'ha tallat abans d'acabar." ;;
    ca.cutOffDo) msg='Comprova la connexió a internet. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn.' ;;
    ca.away) msg='El lloc on es guarda Agent Hub no respon bé ara mateix. No és cosa del teu ordinador.' ;;
    ca.awayDo) msg='Espera uns minuts. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn.' ;;
    ca.damaged) msg="El fitxer no ha arribat bé. S'ha descartat i no s'ha instal·lat res." ;;
    ca.damagedDo) msg='Torna a copiar la línia de la pàgina web, enganxa-la aquí i prem Retorn.' ;;
    ca.diskFull) msg="No queda espai al disc d'aquest ordinador." ;;
    ca.diskFullDo) msg='Buida la paperera o esborra alguna cosa grossa. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn.' ;;
    ca.noBuild) msg='Agent Hub necessita Linux de 64 bits amb un processador Intel, AMD o ARM, i aquest ordinador en té un altre.' ;;
    ca.oldMac) msg="Agent Hub necessita macOS 13 o més nou, i aquest Mac en té un d'anterior." ;;
    ca.noMacFile) msg="L'última versió d'Agent Hub encara no té fitxer per a Mac. No és cosa del teu ordinador." ;;
    ca.noMacFileDo) msg="Torna-ho a provar d'aquí a uns dies: copia la línia de la pàgina web, enganxa-la aquí i prem Retorn." ;;
    ca.macOpen) msg='Per obrir-lo un altre dia, prem Ordre i Espai, escriu Agent Hub i prem Retorn.' ;;
    ca.macBackground) msg="Potser el teu Mac avisa que ha afegit agenthub en segon pla.\nÉs Agent Hub: deixa'l activat." ;;
    ca.macFolders) msg='També pot preguntar si agenthub pot obrir les teves carpetes.\nPrem Permet: allà viuen els teus agents.' ;;
    ca.diskFullMac) msg='Buida la paperera o esborra alguna cosa grossa. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn.' ;;
    ca.notStarted) msg="Agent Hub està instal·lat, però no s'ha engegat." ;;
    ca.notStartedDo) msg="Reinicia l'ordinador. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn." ;;
    ca.portTaken) msg='Agent Hub està instal·lat, però un altre programa fa servir la seva adreça.' ;;
    ca.portTakenDo) msg='Tanca aquell programa, o escriu això aquí: ~/.local/bin/agenthub port next' ;;
    ca.stillOpen) msg="Agent Hub és obert, i abans s'ha de tancar." ;;
    ca.stillOpenDo) msg="Reinicia l'ordinador. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn." ;;
    ca.noLinger) msg="S'atura quan tanques la sessió d'aquest ordinador." ;;
    ca.other) msg='Ha passat una cosa inesperada.' ;;
    ca.otherDo) msg='Torna a copiar la línia de la pàgina web, enganxa-la aquí i prem Retorn.' ;;
    ca.guide) msg="Si torna a passar, aquesta pàgina t'ajuda:" ;;
    ca.detail) msg='Si demanes ajuda, ensenya també això: {0}' ;;
    ca.noTool) msg='A aquest ordinador li falta una petita eina que la instal·lació necessita.' ;;
    ca.noToolDo) msg='Instal·la curl i sha256sum amb la botiga de programes del teu sistema. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn.' ;;

    *) msg="$1" ;;
  esac
  printf '%s' "$msg" | sed 's/\\n/\
/g'
}

# --- Drawing ---------------------------------------------------------------------------------------

# Sentences keep the colour of the terminal. Only marks and the bar have a colour, one that reads on
# a dark and on a light background.
live=0
step=""
clock=0
escape="$(printf '\033')"
off="" bold="" teal="" green="" amber="" grey="" white=""
tick="[ok]" full="#" empty="-" drawings=0

open_screen() {
  [ -t 1 ] && [ -z "${NO_COLOR:-}" ] && [ "${TERM:-dumb}" != "dumb" ] || return 0
  live=1
  off="${escape}[0m" bold="${escape}[1m"
  case "${COLORTERM:-}:$TERM" in
    truecolor:* | 24bit:*)
      teal="${escape}[38;2;18;165;148m" green="${escape}[38;2;46;168;106m" amber="${escape}[38;2;208;138;30m"
      grey="${escape}[38;2;128;136;140m" white="${escape}[1;38;2;255;255;255;48;2;18;165;148m"
      ;;
    *256color*)
      teal="${escape}[38;5;36m" green="${escape}[38;5;35m" amber="${escape}[38;5;172m"
      grey="${escape}[38;5;245m" white="${escape}[1;38;5;231;48;5;36m"
      ;;
    *) teal="${escape}[36m" green="${escape}[32m" amber="${escape}[33m" grey="${escape}[2m" white="${escape}[1;37;46m" ;;
  esac
  # The text console of Linux has few characters, and so has a system that does not use UTF-8.
  case "$TERM:${LC_ALL:-${LC_CTYPE:-${LANG:-}}}" in
    linux:*) ;;
    *:*[Uu][Tt][Ff]8* | *:*[Uu][Tt][Ff]-8*) drawings=1 tick=" ✓ " full="■" empty="·" ;;
  esac
  printf '%s' "${escape}[?25l"
}

# A line that is half drawn goes away, and the cursor comes back.
close_screen() {
  [ "$live" = "1" ] || return 0
  [ -z "$step" ] || printf '\r%s' "${escape}[K"
  printf '%s' "${escape}[?25h"
  live=0
}

columns() {
  size="$(stty size 2>/dev/null </dev/tty || true)"
  size="${size#* }"
  case "$size" in
    '' | 0 | *[!0-9]*) echo 80 ;;
    *) echo "$size" ;;
  esac
}

# Prints a text in a colour, with a margin, cut at spaces to the width of the terminal.
words() {
  if [ "$live" != "1" ]; then
    printf '%s\n' "$1" | sed 's/^/   /'
    return 0
  fi
  width=$(($(columns) - 4))
  [ "$width" -le 76 ] || width=76
  [ "$width" -ge 20 ] || width=20
  case "$1" in
    http*) printf '%s\n' "$1" ;;
    *) printf '%s\n' "$1" | fold -s -w "$width" ;;
  esac | sed "s/^/   ${2:-}/; s/\$/$off/"
}

# Draws the line of the running step again. It turns the wrap of long lines off meanwhile.
draw() {
  printf '\r%s%s%s%s' "${escape}[?7l" "$1" "${escape}[K" "${escape}[?7h"
}

# `repeat 3 x` prints xxx.
repeat() {
  count="$1"
  while [ "$count" -gt 0 ]; do
    printf '%s' "$2"
    count=$((count - 1))
  done
}

# The bar for $1 of $2 bytes, in $3 cells.
bar() {
  part=$(($1 / 1000 * $3 / ($2 / 1000)))
  [ "$part" -le "$3" ] || part="$3"
  printf '  %s%s%s%s%s' "$teal" "$(repeat "$part" "$full")" "$grey" "$(repeat $(($3 - part)) "$empty")" "$off"
}

# The percent and the amount for $1 of $2 bytes.
amount() {
  percent=$(($1 / 1000 * 100 / ($2 / 1000)))
  [ "$percent" -le 100 ] || percent=100
  text amount | sed "s/{0}/$(printf '%3d' "$percent")/; s/{1}/$(($1 / 1000000))/; s/{2}/$(($2 / 1000000))/"
}

# Draws the running step: three dots that move and, when the end is known, a true bar.
show_step() {
  [ "$live" = "1" ] || return 0
  clock=$(((clock + 1) % 8))
  if [ "$drawings" = "1" ]; then
    case "$clock" in
      0 | 1) dots="•··" ;;
      4 | 5) dots="··•" ;;
      *) dots="·•·" ;;
    esac
  else
    case "$clock" in
      0 | 1) dots=".  " ;;
      4 | 5) dots="..." ;;
      *) dots=".. " ;;
    esac
  fi
  line="   $teal$dots$off  $label"
  if [ "${2:-0}" -gt 0 ]; then
    room=$(($(columns) - 48))
    end="$(amount "$1" "$2")"
    # A narrow terminal shows the bar and the percent alone.
    if [ "$room" -lt 8 ]; then
      room=$((room + 18))
      end="${end%%   [0-9]*}"
    fi
    [ "$room" -le 28 ] || room=28
    [ "$room" -ge 4 ] || room=4
    line="$line$(bar "$1" "$2" "$room")  $end"
  fi
  draw "$line"
}

start_step() {
  step="$1"
  label="$(text "$1")"
  if [ "$live" = "1" ]; then show_step; else printf '   %s...\n' "$label"; fi
}

complete_step() {
  if [ "$live" = "1" ]; then draw "   $green$tick$off  $(text "$1")"; else printf '   [ok] %s' "$(text "$1")"; fi
  printf '\n'
  step=""
}

opening() {
  printf '\n'
  if [ "$drawings" = "1" ]; then
    # The mark of Agent Hub: a speech bubble with three dots.
    printf '   %s\n' "${teal}▄▄▄▄▄▄▄▄▄$off"
    printf '   %s   %s\n' "$white  • • •  $off" "${bold}Agent Hub$off"
    printf '   %s\n' "${teal}▀▀█▀▀▀▀▀▀$off"
  else
    printf '   %s\n' "$teal${bold}Agent Hub$off"
  fi
  printf '\n'
  words "$(text "$1")"
  words "$(text calm)"
  printf '\n'
}

# --- Problems --------------------------------------------------------------------------------------

# Ends the install: what happened, the next thing to do, and the detail in small.
fail() {
  if [ "$live" = "1" ] && [ -n "$step" ]; then
    draw "    $amber!$off   $(text notDone)"
    printf '\n'
    step=""
  fi
  {
    printf '\n'
    if [ "$1" != "notStarted" ] && [ "$1" != "portTaken" ]; then
      words "$(text problem)" "$amber"
      printf '\n'
    fi
    words "$(text "$1")"
    # On a computer where Agent Hub can never run, another try would not help.
    if [ "$1" != "noBuild" ] && [ "$1" != "oldMac" ]; then
      if [ "$1$mac" = "diskFull1" ]; then words "$(text diskFullMac)"; else words "$(text "$1Do")"; fi
      printf '\n'
      words "$(text guide)"
      words "https://github.com/guplem/AgentHub/blob/main/docs/install/$lang.md" "$teal"
    fi
    if [ -n "${2:-}" ]; then
      printf '\n'
      words "$(text detail | sed 's/{0}.*//')$(printf '%s' "$2" | tr '\n' ' ')" "$grey"
    fi
    printf '\n'
  } >&2
  exit 1
}

temp=""
staged=""
job=""

# Runs at every end, also after Ctrl+C.
clean_up() {
  # The files go first: after the terminal closed, a print can end the script.
  [ -z "$staged" ] || rm -f "$staged"
  [ -z "$temp" ] || rm -rf "$temp"
  close_screen
}

cancel() {
  trap '' INT TERM HUP
  [ -z "$job" ] || kill "$job" 2>/dev/null || true
  [ -n "$step" ] || printf '\n'
  clean_up
  words "$(text cancelled)"
  printf '\n'
  exit 130
}

# --- The install -----------------------------------------------------------------------------------

from="${AGENTHUB_INSTALL_FROM:-https://github.com/guplem/AgentHub/releases/latest/download}"
bin_folder="$HOME/.local/bin"
target="$bin_folder/agenthub"

find_asset() {
  if [ "$mac" = "1" ]; then
    version="$(sw_vers -productVersion 2>/dev/null || true)"
    case "${version%%.*}" in
      '' | *[!0-9]*) ;;
      *) [ "${version%%.*}" -ge 13 ] || fail oldMac "macOS $version" ;;
    esac
    # A Terminal that runs for Intel on an Apple chip says x86_64, so the chip itself is asked.
    if [ "$(sysctl -n hw.optional.arm64 2>/dev/null || true)" = "1" ]; then
      asset="agenthub-macos-arm64"
    else
      asset="agenthub-macos-x64"
    fi
    return 0
  fi
  [ "$(uname -s)" = "Linux" ] || fail noBuild
  case "$(uname -m)" in
    x86_64 | amd64) asset="agenthub-linux-x64" ;;
    aarch64 | arm64) asset="agenthub-linux-arm64" ;;
    *) fail noBuild ;;
  esac
}

# The bytes of a file, 0 when it is not there yet.
size_of() {
  # shellcheck disable=SC2012 # `wc -c` reads the whole file on some systems.
  size="$(ls -ln "$1" 2>/dev/null | awk '{ print $5; exit }')"
  echo "${size:-0}"
}

# Waits for the job in the background and draws meanwhile. Gives back its exit code.
# With a file and the headers of its download, the step shows how much of it arrived.
wait_for_job() {
  total="${3:-0}"
  while kill -0 "$job" 2>/dev/null; do
    if [ -n "${2:-}" ] && [ "$total" = "0" ]; then
      # A redirect gives headers too: the last length is the one of the file.
      total="$(tr -d '\r' <"$2" 2>/dev/null | awk 'tolower($1) == "content-length:" { n = $2 } /^HTTP/ { n = 0 } END { print n + 0 }' || echo 0)"
      [ "$total" -gt 1000000 ] || total=0
    fi
    if [ -n "${1:-}" ] && [ "$total" -gt 0 ]; then show_step "$(size_of "$1")" "$total"; else show_step; fi
    sleep 0.1 2>/dev/null || sleep 1
  done
  code=0
  wait "$job" || code=$?
  job=""
  return "$code"
}

# Downloads a file of the release, from a folder or an address, to the temp folder.
get_file() {
  file="$temp/$1"
  headers="$temp/headers"
  errors="$temp/errors"
  : >"$headers"
  total=0
  if [ -d "$from" ]; then
    [ -f "$from/$1" ] || fail away "$from/$1"
    total="$(size_of "$from/$1")"
    [ "$total" -gt 1000000 ] || total=0
    cp "$from/$1" "$file" 2>"$errors" &
  elif command -v curl >/dev/null 2>&1; then
    # It gives up when nothing arrives for a minute.
    curl -fsSL --connect-timeout 30 --speed-limit 1 --speed-time 60 -D "$headers" -o "$file" "$from/$1" 2>"$errors" &
  else
    wget -q -T 60 -O "$file" "$from/$1" 2>"$errors" &
  fi
  job=$!
  code=0
  wait_for_job "$file" "$headers" "$total" || code=$?
  if [ "$code" = "0" ]; then return 0; fi
  detail="$(cat "$errors") ($code)"
  # 22 is an answer that is no file, 23 a disk that takes no more (curl).
  case "$code:$detail" in
    23:* | *"No space left"* | *"quota"*) fail diskFull "$detail" ;;
    22:*) fail away "$detail" ;;
    # A secure connection that fails, such as with a wrong clock, is not a missing internet.
    35:* | 51:* | 60:*) fail other "$detail" ;;
    # wget: 3 is a file that it cannot write, 8 an answer that is no file.
    3:*) command -v curl >/dev/null 2>&1 || fail diskFull "$detail" ;;
    8:*) command -v curl >/dev/null 2>&1 || fail away "$detail" ;;
  esac
  if [ "$(size_of "$file")" -gt 0 ]; then fail cutOff "$detail"; fi
  fail offline "$detail"
}

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1"; else shasum -a 256 "$1"; fi
}

# The line of the program in SHA256SUMS: "<hash>  <name>", or "<hash> *<name>".
expected_hash() {
  awk -v name="$asset" '{ file = $2; sub(/^\*/, "", file); if (file == name) print $1 }' "$temp/SHA256SUMS"
}

# Compares the download with its line in SHA256SUMS.
check_download() {
  expected="$(expected_hash)"
  [ -n "$expected" ] || fail away "SHA256SUMS: $asset"
  sha256_of "$temp/$asset" >"$temp/hash" &
  job=$!
  wait_for_job || fail damaged
  actual="$(cut -d ' ' -f 1 "$temp/hash")"
  [ "$actual" = "$expected" ] || fail damaged "SHA256SUMS has another checksum."
}

place_program() {
  # A running Agent Hub keeps its old file open: a rename swaps the file in one step. The temp
  # name sits in the same folder, so the move is a rename on one file system.
  staged="$target.new-$$"
  {
    mkdir -p "$bin_folder" && cp "$temp/$asset" "$staged" && chmod 755 "$staged" && mv -f "$staged" "$target"
  } 2>"$temp/errors" || {
    detail="$(cat "$temp/errors")"
    case "$detail" in
      *"No space left"* | *"quota"*) fail diskFull "$detail" ;;
      *) fail other "$detail" ;;
    esac
  }
  staged=""
}

# Runs agenthub, and keeps what it prints out of the picture.
run_agenthub() {
  "$target" "$@" </dev/null >"$temp/printed" 2>"$temp/errors" &
  job=$!
  wait_for_job
}

ending() {
  address="$(grep -o 'http://127\.0\.0\.1:[0-9]*' "$temp/printed" | head -n 1 || true)"
  opens=1
  [ "${AGENTHUB_INSTALL_NO_OPEN:-}" != "1" ] || opens=0
  # A computer with no desktop has no browser to open. A Mac always has one.
  if [ "$mac" != "1" ]; then
    [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ] && command -v xdg-open >/dev/null 2>&1 || opens=0
  fi
  printf '\n'
  words "$(text ready)" "$green"
  printf '\n'
  [ "$opens" != "1" ] || words "$(text opens)"
  if [ -n "$address" ]; then
    if [ "$opens" = "1" ]; then words "$(text address)"; else words "$(text addressOnly)"; fi
    words "$address" "$teal"
  fi
  printf '\n'
  words "$(text "$1")"
  if [ "$mac" = "1" ]; then
    words "$(text macOpen)"
    printf '\n'
    [ "$1" != "next" ] || words "$(text macBackground)"
    words "$(text macFolders)"
  fi
  # Linux can stop the programs of a person who signs out.
  case "$(loginctl show-user "$(id -un)" --property=Linger 2>/dev/null || true)" in
    *=no) words "$(text noLinger)" ;;
  esac
  printf '\n'
  if [ "$opens" = "1" ]; then "$target" open </dev/null >/dev/null 2>&1 || true; fi
}

main() {
  trap clean_up EXIT
  trap cancel INT TERM HUP
  open_screen
  if [ -e "$target" ]; then opening helloAgain; else opening hello; fi
  find_asset
  command -v sha256sum >/dev/null 2>&1 || command -v shasum >/dev/null 2>&1 || fail noTool sha256sum
  [ -d "$from" ] || command -v curl >/dev/null 2>&1 || command -v wget >/dev/null 2>&1 || fail noTool curl
  temp="$(mktemp -d 2>/dev/null)" || fail other "mktemp"

  start_step downloading
  get_file SHA256SUMS
  # A release goes out also when its build for the Mac failed.
  if [ "$mac" = "1" ] && [ -z "$(expected_hash)" ] && grep -q '^# version ' "$temp/SHA256SUMS"; then
    fail noMacFile "$asset"
  fi
  get_file "$asset"
  complete_step downloaded
  start_step checking
  check_download
  complete_step checked
  start_step placing
  place_program
  complete_step placed

  # It picks the port, sets the start at sign-in, stops an older version and starts the new one.
  start_step starting
  AGENTHUB_LANG="$lang"
  export AGENTHUB_LANG
  after=next
  code=0
  run_agenthub service install || code=$?
  # Its exit codes: src/server/platform/exit-codes.ts. A slow computer can need a second try.
  case "$code" in
    0 | 5 | 6 | 7) ;;
    *)
      code=0
      run_agenthub service install || code=$?
      ;;
  esac
  case "$code" in
    0) ;;
    # It runs, but it will not start by itself.
    6) after=nextByHand ;;
    5) fail portTaken "$(cat "$temp/errors")" ;;
    7) fail stillOpen "$(cat "$temp/errors")" ;;
    *) fail notStarted "$(cat "$temp/errors")" ;;
  esac
  complete_step started
  # From here on, Agent Hub runs: Ctrl+C only closes the script.
  trap 'exit 0' INT TERM HUP
  ending "$after"
}

main "$@"
