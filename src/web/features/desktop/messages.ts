import { defineMessages } from "../../app/i18n/index.ts";

export const messages = defineMessages({
  en: {
    title: "This computer",
    keepAwake: "Keep this computer awake",
    keepAwakeText:
      "While Agent Hub runs, the computer does not go to sleep, so your agents stay reachable from your phone. The screen can still turn off.",
    keepAwakeMissing: "Agent Hub cannot keep this computer awake.",
    saveFailed: "The change was not saved. Try again.",
  },
  es: {
    title: "Este ordenador",
    keepAwake: "Mantener este ordenador despierto",
    keepAwakeText:
      "Mientras Agent Hub funciona, el ordenador no se suspende, así que puedes llegar a tus agentes desde el móvil. La pantalla se puede apagar igualmente.",
    keepAwakeMissing: "Agent Hub no puede mantener despierto este ordenador.",
    saveFailed: "No se ha guardado el cambio. Vuelve a probar.",
  },
  ca: {
    title: "Aquest ordinador",
    keepAwake: "Mantén aquest ordinador despert",
    keepAwakeText:
      "Mentre Agent Hub funciona, l'ordinador no se suspèn, així que pots arribar als teus agents des del mòbil. La pantalla es pot apagar igualment.",
    keepAwakeMissing: "Agent Hub no pot mantenir despert aquest ordinador.",
    saveFailed: "No s'ha desat el canvi. Torna-ho a provar.",
  },
});
