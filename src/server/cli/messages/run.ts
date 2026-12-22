import { defineMessages } from "../../platform/texts.ts";

export const messages = defineMessages({
  en: {
    running: "Agent Hub is running at {url}",
    secondInstance: "Agent Hub is already running. Open {url} in your browser.",
    portTaken:
      "Agent Hub cannot start: another program uses port {port}.\nClose that program, or choose another port with: agenthub port next",
    portTakenEnv:
      "Agent Hub cannot start: another program uses port {port}.\nClose that program, or set another number in the variable AGENTHUB_PORT.",
    failed: "Agent Hub could not start: {reason}\nTry again. If it keeps failing, restart the computer.",
    lockLost: "Another Agent Hub was started, so this one stops.",
  },
  es: {
    running: "Agent Hub está en marcha en {url}",
    secondInstance: "Agent Hub ya está en marcha. Abre {url} en el navegador.",
    portTaken:
      "Agent Hub no puede arrancar: otro programa usa el puerto {port}.\nCierra ese programa, o elige otro puerto con: agenthub port next",
    portTakenEnv:
      "Agent Hub no puede arrancar: otro programa usa el puerto {port}.\nCierra ese programa, o pon otro número en la variable AGENTHUB_PORT.",
    failed:
      "Agent Hub no ha podido arrancar: {reason}\nVuelve a intentarlo. Si sigue fallando, reinicia el ordenador.",
    lockLost: "Se ha abierto otro Agent Hub, así que este se cierra.",
  },
  ca: {
    running: "Agent Hub funciona a {url}",
    secondInstance: "Agent Hub ja està en marxa. Obre {url} al navegador.",
    portTaken:
      "Agent Hub no es pot engegar: un altre programa fa servir el port {port}.\nTanca aquell programa, o tria un altre port amb: agenthub port next",
    portTakenEnv:
      "Agent Hub no es pot engegar: un altre programa fa servir el port {port}.\nTanca aquell programa, o posa un altre número a la variable AGENTHUB_PORT.",
    failed:
      "Agent Hub no s'ha pogut engegar: {reason}\nTorna-ho a provar. Si continua fallant, reinicia l'ordinador.",
    lockLost: "S'ha obert un altre Agent Hub, així que aquest es tanca.",
  },
});
