import { defineMessages } from "../../app/i18n/index.ts";

export const messages = defineMessages({
  en: {
    tab: "Panel",
    title: "Panel of {name}",
    gone: "This panel is not there any more",
    goneText: "Ask your agent in a chat to make it again.",
    problem: "Something in this panel does not work.",
    askFix: "Ask the agent to fix it",
    fixText:
      "Something in your panel does not work. Please find the problem in index.html and fix it. The error is: {detail}",
    failed: "The panel did not load",
    failedText: "Check that your computer is on, then try again.",
    tryAgain: "Try again",
  },
  es: {
    tab: "Panel",
    title: "Panel de {name}",
    gone: "Este panel ya no está",
    goneText: "Pídele a tu agente en un chat que lo vuelva a hacer.",
    problem: "Algo de este panel no funciona.",
    askFix: "Pedir al agente que lo arregle",
    fixText:
      "Algo de tu panel no funciona. Busca el problema en index.html y arréglalo, por favor. El error es: {detail}",
    failed: "El panel no se ha cargado",
    failedText: "Comprueba que tu ordenador está encendido y vuelve a intentarlo.",
    tryAgain: "Volver a intentar",
  },
  ca: {
    tab: "Panell",
    title: "Panell de {name}",
    gone: "Aquest panell ja no hi és",
    goneText: "Demana al teu agent en un xat que el torni a fer.",
    problem: "Hi ha alguna cosa d'aquest panell que no funciona.",
    askFix: "Demanar a l'agent que ho arregli",
    fixText:
      "Hi ha alguna cosa del teu panell que no funciona. Busca el problema a index.html i arregla'l, si us plau. L'error és: {detail}",
    failed: "El panell no s'ha carregat",
    failedText: "Comprova que l'ordinador està engegat i torna-ho a provar.",
    tryAgain: "Torna-ho a provar",
  },
});
