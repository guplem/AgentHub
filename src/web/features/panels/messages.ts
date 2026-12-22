import { defineMessages } from "../../app/i18n/index.ts";

export const messages = defineMessages({
  en: {
    tab: "Panel",
    title: "Panel of {name}",
    gone: "This panel is not there any more",
    goneText: "Ask your agent in a chat to make it again.",
    failed: "The panel did not load",
    failedText: "Check that your computer is on, then try again.",
    tryAgain: "Try again",
  },
  es: {
    tab: "Panel",
    title: "Panel de {name}",
    gone: "Este panel ya no está",
    goneText: "Pídele a tu agente en un chat que lo vuelva a hacer.",
    failed: "El panel no se ha cargado",
    failedText: "Comprueba que tu ordenador está encendido y vuelve a probar.",
    tryAgain: "Volver a probar",
  },
  ca: {
    tab: "Panell",
    title: "Panell de {name}",
    gone: "Aquest panell ja no hi és",
    goneText: "Demana al teu agent en un xat que el torni a fer.",
    failed: "El panell no s'ha carregat",
    failedText: "Comprova que l'ordinador està engegat i torna-ho a provar.",
    tryAgain: "Torna-ho a provar",
  },
});
