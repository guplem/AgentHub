import { defineMessages } from "../../platform/texts.ts";

export const messages = defineMessages({
  en: {
    usage: "Use: agenthub service install, agenthub service remove, or agenthub service status",
    installed: "Agent Hub now starts by itself when you sign in.",
    notSaved: "Agent Hub could not set itself to start when you sign in. Try again, or restart the computer.",
    removed: "Agent Hub no longer starts when you sign in. Your agents and data stay.",
    statusOn: "Agent Hub starts by itself when you sign in.",
    statusOff: "Agent Hub does not start by itself. To turn it on, run: agenthub service install",
    noLinger:
      "Agent Hub stops when you sign out. An administrator can keep it running with: sudo loginctl enable-linger {user}",
  },
  es: {
    usage: "Uso: agenthub service install, agenthub service remove, o agenthub service status",
    installed: "Agent Hub arranca ahora solo al iniciar la sesión.",
    notSaved:
      "Agent Hub no ha podido configurarse para arrancar al iniciar la sesión. Vuelve a probar, o reinicia el ordenador.",
    removed: "Agent Hub ya no arranca al iniciar la sesión. Tus agentes y tus datos se quedan.",
    statusOn: "Agent Hub arranca solo al iniciar la sesión.",
    statusOff: "Agent Hub no arranca solo. Para activarlo, ejecuta: agenthub service install",
    noLinger:
      "Agent Hub se detiene al cerrar la sesión. Un administrador puede mantenerlo con: sudo loginctl enable-linger {user}",
  },
  ca: {
    usage: "Ús: agenthub service install, agenthub service remove, o agenthub service status",
    installed: "Agent Hub ara s'engega sol en iniciar la sessió.",
    notSaved:
      "Agent Hub no s'ha pogut configurar per engegar-se en iniciar la sessió. Torna-ho a provar, o reinicia l'ordinador.",
    removed: "Agent Hub ja no s'engega en iniciar la sessió. Els teus agents i les teves dades es queden.",
    statusOn: "Agent Hub s'engega sol en iniciar la sessió.",
    statusOff: "Agent Hub no s'engega sol. Per activar-ho, executa: agenthub service install",
    noLinger:
      "Agent Hub s'atura en tancar la sessió. Un administrador el pot mantenir amb: sudo loginctl enable-linger {user}",
  },
});
