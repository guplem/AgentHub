import { defineMessages } from "../../platform/texts.ts";

// The page that shows when Agent Hub cannot open yet. Its reader never uses a terminal.
export const messages = defineMessages({
  en: {
    startingTitle: "Agent Hub is starting",
    startingText: "This can take a minute or two. It opens here by itself.",
    portTakenTitle: "Agent Hub cannot start",
    portTakenText: "Another program on this computer uses the address of Agent Hub.",
    usePortText:
      "Agent Hub can use another address. Saved links to the old one stop working. You can find the new address for your phone in Other devices.",
    usePort: "Use another address",
    closeText: "Or close the other program, and then try again.",
    portFixedText: "Agent Hub is set to use only port {port}. Close the other program, and then try again.",
    failedTitle: "Agent Hub did not start",
    failedText:
      "Try again. If it fails again, restart the computer. If it still fails, install Agent Hub again: your agents stay.",
    tryAgain: "Try again",
    readyTitle: "Agent Hub is ready",
    open: "Open Agent Hub",
  },
  es: {
    startingTitle: "Agent Hub está arrancando",
    startingText: "Puede tardar uno o dos minutos. Se abrirá aquí solo.",
    portTakenTitle: "Agent Hub no puede arrancar",
    portTakenText: "Otro programa de este ordenador usa la dirección de Agent Hub.",
    usePortText:
      "Agent Hub puede usar otra dirección. Los enlaces guardados con la antigua dejarán de funcionar. La dirección nueva para el móvil estará en Otros dispositivos.",
    usePort: "Usar otra dirección",
    closeText: "O cierra el otro programa y vuelve a intentarlo.",
    portFixedText:
      "Agent Hub está configurado para usar solo el puerto {port}. Cierra el otro programa y vuelve a intentarlo.",
    failedTitle: "Agent Hub no ha arrancado",
    failedText:
      "Vuelve a intentarlo. Si vuelve a fallar, reinicia el ordenador. Si sigue fallando, instala Agent Hub de nuevo: tus agentes no se borran.",
    tryAgain: "Volver a intentar",
    readyTitle: "Agent Hub está listo",
    open: "Abrir Agent Hub",
  },
  ca: {
    startingTitle: "Agent Hub s'està engegant",
    startingText: "Pot trigar un o dos minuts. S'obrirà aquí tot sol.",
    portTakenTitle: "Agent Hub no es pot engegar",
    portTakenText: "Un altre programa d'aquest ordinador fa servir l'adreça d'Agent Hub.",
    usePortText:
      "Agent Hub pot fer servir una altra adreça. Els enllaços desats amb l'antiga deixaran de funcionar. L'adreça nova per al mòbil serà a Altres dispositius.",
    usePort: "Fes servir una altra adreça",
    closeText: "O tanca l'altre programa i torna-ho a provar.",
    portFixedText:
      "Agent Hub està configurat per fer servir només el port {port}. Tanca l'altre programa i torna-ho a provar.",
    failedTitle: "Agent Hub no s'ha engegat",
    failedText:
      "Torna-ho a provar. Si torna a fallar, reinicia l'ordinador. Si continua fallant, torna a instal·lar Agent Hub: els teus agents no s'esborren.",
    tryAgain: "Torna-ho a provar",
    readyTitle: "Agent Hub està a punt",
    open: "Obre Agent Hub",
  },
});
