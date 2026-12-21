import { defineMessages } from "../../app/i18n/index.ts";

export const messages = defineMessages({
  en: {
    title: "This computer",
    keepAwake: "Keep this computer awake",
    keepAwakeText:
      "While Agent Hub is open, the computer does not go to sleep by itself, so you can use your agents from your phone. The screen can still turn off.",
    keepAwakeMissing:
      "Agent Hub cannot keep this computer awake. Turn off sleep in the computer's own settings.",
    onlyHere: "You can change this on the computer where Agent Hub runs.",
    loadFailed: "These settings did not load. Check the connection and try again.",
    retry: "Try again",
    saveFailed: "The change was not saved. Check the connection and try again.",
    updates: "Updates",
    version: "Version {version}",
    autoUpdate: "Update automatically",
    autoUpdateText: "Agent Hub installs each new version by itself, when no agent is busy, and starts again.",
    updateNow: "Update now",
    lastCheck: "Last check: {when}",
    neverChecked: "Not checked yet.",
    checking: "Looking for a new version…",
    installing: "Installing version {version}…",
    waiting: "Version {version} installs as soon as no agent is busy.",
    restarting: "Agent Hub starts again with version {version}…",
    restartNeeded: "Version {version} is installed. Restart Agent Hub to use it.",
    upToDate: "This is the newest version.",
    failing:
      "Agent Hub could not update since {when}. Check that this computer is connected to the internet. Agent Hub keeps trying.",
    development: "This copy runs from the source code, so it does not update itself.",
    noKey: "Updates are not ready yet.",
  },
  es: {
    title: "Este ordenador",
    keepAwake: "Mantener este ordenador despierto",
    keepAwakeText:
      "Mientras Agent Hub está abierto, el ordenador no se duerme solo y puedes usar tus agentes desde el móvil. La pantalla sí se puede apagar.",
    keepAwakeMissing:
      "Agent Hub no puede evitar que este ordenador se duerma. Desactiva la suspensión en los ajustes del ordenador.",
    onlyHere: "Puedes cambiarlo en el ordenador donde funciona Agent Hub.",
    loadFailed: "Estos ajustes no se han cargado. Comprueba la conexión e inténtalo de nuevo.",
    retry: "Intentar de nuevo",
    saveFailed: "No se ha guardado el cambio. Comprueba la conexión e inténtalo de nuevo.",
    updates: "Actualizaciones",
    version: "Versión {version}",
    autoUpdate: "Actualizar automáticamente",
    autoUpdateText:
      "Agent Hub instala cada versión nueva solo, cuando ningún agente está trabajando, y vuelve a arrancar.",
    updateNow: "Actualizar ahora",
    lastCheck: "Última comprobación: {when}",
    neverChecked: "Aún no se ha comprobado.",
    checking: "Buscando una versión nueva…",
    installing: "Instalando la versión {version}…",
    waiting: "La versión {version} se instala en cuanto ningún agente esté trabajando.",
    restarting: "Agent Hub vuelve a arrancar con la versión {version}…",
    restartNeeded: "La versión {version} está instalada. Reinicia Agent Hub para usarla.",
    upToDate: "Es la versión más nueva.",
    failing:
      "Agent Hub no se ha podido actualizar desde {when}. Comprueba que este ordenador está conectado a internet. Agent Hub lo sigue intentando.",
    development: "Esta copia funciona desde el código fuente, así que no se actualiza sola.",
    noKey: "Las actualizaciones aún no están listas.",
  },
  ca: {
    title: "Aquest ordinador",
    keepAwake: "Mantenir aquest ordinador despert",
    keepAwakeText:
      "Mentre Agent Hub està obert, l'ordinador no s'adorm sol i pots fer servir els teus agents des del mòbil. La pantalla sí que es pot apagar.",
    keepAwakeMissing:
      "Agent Hub no pot evitar que aquest ordinador s'adormi. Desactiva la suspensió als ajustos de l'ordinador.",
    onlyHere: "Ho pots canviar a l'ordinador on funciona Agent Hub.",
    loadFailed: "Aquests ajustos no s'han carregat. Comprova la connexió i torna-ho a provar.",
    retry: "Torna-ho a provar",
    saveFailed: "No s'ha desat el canvi. Comprova la connexió i torna-ho a provar.",
    updates: "Actualitzacions",
    version: "Versió {version}",
    autoUpdate: "Actualitzar automàticament",
    autoUpdateText:
      "Agent Hub instal·la cada versió nova sol, quan cap agent no treballa, i es torna a engegar.",
    updateNow: "Actualitza ara",
    lastCheck: "Última comprovació: {when}",
    neverChecked: "Encara no s'ha comprovat.",
    checking: "S'està buscant una versió nova…",
    installing: "S'està instal·lant la versió {version}…",
    waiting: "La versió {version} s'instal·la tan aviat com cap agent no estigui treballant.",
    restarting: "Agent Hub es torna a engegar amb la versió {version}…",
    restartNeeded: "La versió {version} està instal·lada. Reinicia Agent Hub per fer-la servir.",
    upToDate: "És la versió més nova.",
    failing:
      "Agent Hub no s'ha pogut actualitzar des de {when}. Comprova que aquest ordinador està connectat a internet. Agent Hub ho continua provant.",
    development: "Aquesta còpia funciona des del codi font, així que no s'actualitza sola.",
    noKey: "Les actualitzacions encara no estan a punt.",
  },
});
