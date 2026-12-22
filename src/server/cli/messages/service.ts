import { defineMessages } from "../../platform/texts.ts";

export const messages = defineMessages({
  en: {
    usage: "Choose one: install, remove or status. For example: agenthub service status",
    installed: "Agent Hub now starts by itself when you sign in.",
    notSaved:
      "Agent Hub could not be set to start when you sign in.\nTry again: agenthub service install. If it fails again, ask for help.",
    removed: "Agent Hub no longer starts when you sign in. Your agents and data are not deleted.",
    notRemoved: "Agent Hub could not be turned off. Try again: agenthub service remove",
    statusOn: "Agent Hub starts by itself when you sign in.",
    statusOff: "Agent Hub does not start by itself. To turn it on, run: agenthub service install",
    noLinger: "Agent Hub stops when you sign out of this computer. Ask an administrator to keep it on.",
  },
  es: {
    usage: "Elige una opción: install, remove o status. Por ejemplo: agenthub service status",
    installed: "Ahora Agent Hub arranca solo al iniciar sesión.",
    notSaved:
      "No se ha podido hacer que Agent Hub arranque al iniciar sesión.\nVuelve a intentarlo con: agenthub service install. Si vuelve a fallar, pide ayuda.",
    removed: "Agent Hub ya no arranca al iniciar sesión. Tus agentes y datos no se borran.",
    notRemoved:
      "No se ha podido quitar el arranque automático de Agent Hub. Vuelve a intentarlo con: agenthub service remove",
    statusOn: "Agent Hub arranca solo al iniciar sesión.",
    statusOff: "Agent Hub no arranca solo. Para activarlo, ejecuta: agenthub service install",
    noLinger:
      "Agent Hub se detiene al cerrar la sesión de este ordenador. Pide a un administrador que lo deje en marcha.",
  },
  ca: {
    usage: "Tria una opció: install, remove o status. Per exemple: agenthub service status",
    installed: "Agent Hub ara s'engega sol en iniciar sessió.",
    notSaved:
      "No s'ha pogut configurar Agent Hub perquè s'engegui en iniciar sessió.\nTorna-ho a provar: agenthub service install. Si torna a fallar, demana ajuda.",
    removed: "Agent Hub ja no s'engega en iniciar sessió. Els teus agents i les teves dades no s'esborren.",
    notRemoved: "No s'ha pogut desactivar Agent Hub. Torna-ho a provar: agenthub service remove",
    statusOn: "Agent Hub s'engega sol en iniciar sessió.",
    statusOff: "Agent Hub no s'engega sol. Per activar-ho, executa: agenthub service install",
    noLinger:
      "Agent Hub s'atura quan tanques la sessió en aquest ordinador. Demana a un administrador que el mantingui engegat.",
  },
});
