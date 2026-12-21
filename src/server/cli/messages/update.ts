import { defineMessages } from "../../platform/texts.ts";

export const messages = defineMessages({
  en: {
    checking: "Looking for a new version of Agent Hub…",
    upToDate: "Agent Hub {version} is the newest version.",
    updated: "Agent Hub is updated to {version}.",
    restarting: "Agent Hub is updated to {version}, and starts again now.",
    waiting: "Agent Hub {version} installs as soon as no agent is busy.",
    restartNeeded: "Agent Hub is updated to {version}. Start it again to use it: agenthub restart",
    failed: "The update did not work: {reason}\nNothing changed. Try again later.",
    failedLater: "The update did not work. Agent Hub tries again by itself later.",
    development: "This copy runs from the source code, so it does not update itself.",
    noKey: "Updates are not ready yet: this version has no release key.",
  },
  es: {
    checking: "Buscando una versión nueva de Agent Hub…",
    upToDate: "Agent Hub {version} es la versión más nueva.",
    updated: "Agent Hub se ha actualizado a {version}.",
    restarting: "Agent Hub se ha actualizado a {version} y vuelve a arrancar ahora.",
    waiting: "Agent Hub {version} se instala en cuanto ningún agente esté trabajando.",
    restartNeeded:
      "Agent Hub se ha actualizado a {version}. Vuelve a arrancarlo para usarla: agenthub restart",
    failed: "La actualización no ha funcionado: {reason}\nNo ha cambiado nada. Vuelve a probar más tarde.",
    failedLater: "La actualización no ha funcionado. Agent Hub lo volverá a intentar solo más tarde.",
    development: "Esta copia funciona desde el código fuente, así que no se actualiza sola.",
    noKey: "Las actualizaciones aún no están listas: esta versión no tiene clave de publicación.",
  },
  ca: {
    checking: "S'està buscant una versió nova d'Agent Hub…",
    upToDate: "Agent Hub {version} és la versió més nova.",
    updated: "Agent Hub s'ha actualitzat a {version}.",
    restarting: "Agent Hub s'ha actualitzat a {version} i es torna a engegar ara.",
    waiting: "Agent Hub {version} s'instal·la tan aviat com cap agent no estigui treballant.",
    restartNeeded:
      "Agent Hub s'ha actualitzat a {version}. Torna a engegar-lo per fer-la servir: agenthub restart",
    failed: "L'actualització no ha funcionat: {reason}\nNo ha canviat res. Torna-ho a provar més tard.",
    failedLater: "L'actualització no ha funcionat. Agent Hub ho tornarà a provar sol més tard.",
    development: "Aquesta còpia funciona des del codi font, així que no s'actualitza sola.",
    noKey: "Les actualitzacions encara no estan a punt: aquesta versió no té clau de publicació.",
  },
});
