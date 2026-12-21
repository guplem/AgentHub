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
  },
});
