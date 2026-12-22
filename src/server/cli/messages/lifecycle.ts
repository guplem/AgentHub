import { defineMessages } from "../../platform/texts.ts";

export const messages = defineMessages({
  en: {
    alreadyRunning: "Agent Hub is already running. Open {url} in your browser.",
    starting: "Starting Agent Hub. This can take a minute…",
    stopping: "Stopping Agent Hub…",
    started: "Agent Hub is running at {url}",
    portTaken:
      "Agent Hub cannot start: another program uses port {port}.\nClose that program, or run: agenthub port next",
    portTakenEnv:
      "Agent Hub cannot start: another program uses port {port}.\nClose that program, or set another number in the variable AGENTHUB_PORT.",
    notStarted:
      "Agent Hub did not start. Try again: agenthub start\nIf it fails again, restart the computer.",
    notRestarted:
      "Agent Hub did not restart. Try again: agenthub restart\nIf it fails again, restart the computer.",
    notRunning: "Agent Hub is not running.",
    stopped: "Agent Hub is stopped.",
    notStopped: "Agent Hub did not stop. Try again: agenthub stop\nIf it fails again, restart the computer.",
    restarted: "Agent Hub started again at {url}",
    opened: "Agent Hub is open in your browser: {url}",
    openByHand: "Open this address in your browser: {url}",
  },
  es: {
    alreadyRunning: "Agent Hub ya está en marcha. Abre {url} en el navegador.",
    starting: "Arrancando Agent Hub. Puede tardar un minuto…",
    stopping: "Deteniendo Agent Hub…",
    started: "Agent Hub está en marcha en {url}",
    portTaken:
      "Agent Hub no puede arrancar: otro programa usa el puerto {port}.\nCierra ese programa, o ejecuta: agenthub port next",
    portTakenEnv:
      "Agent Hub no puede arrancar: otro programa usa el puerto {port}.\nCierra ese programa, o pon otro número en la variable AGENTHUB_PORT.",
    notStarted:
      "Agent Hub no ha arrancado. Vuelve a intentarlo con: agenthub start\nSi vuelve a fallar, reinicia el ordenador.",
    notRestarted:
      "Agent Hub no ha vuelto a arrancar. Vuelve a intentarlo con: agenthub restart\nSi vuelve a fallar, reinicia el ordenador.",
    notRunning: "Agent Hub no está en marcha.",
    stopped: "Agent Hub está detenido.",
    notStopped:
      "Agent Hub no se ha detenido. Vuelve a intentarlo con: agenthub stop\nSi vuelve a fallar, reinicia el ordenador.",
    restarted: "Agent Hub ha vuelto a arrancar en {url}",
    opened: "Agent Hub está abierto en el navegador: {url}",
    openByHand: "Abre esta dirección en el navegador: {url}",
  },
  ca: {
    alreadyRunning: "Agent Hub ja està en marxa. Obre {url} al navegador.",
    starting: "S'està engegant Agent Hub. Pot trigar un minut…",
    stopping: "S'està aturant Agent Hub…",
    started: "Agent Hub funciona a {url}",
    portTaken:
      "Agent Hub no es pot engegar: un altre programa fa servir el port {port}.\nTanca aquell programa, o executa: agenthub port next",
    portTakenEnv:
      "Agent Hub no es pot engegar: un altre programa fa servir el port {port}.\nTanca aquell programa, o posa un altre número a la variable AGENTHUB_PORT.",
    notStarted:
      "Agent Hub no s'ha engegat. Torna-ho a provar: agenthub start\nSi torna a fallar, reinicia l'ordinador.",
    notRestarted:
      "Agent Hub no s'ha tornat a engegar. Torna-ho a provar: agenthub restart\nSi torna a fallar, reinicia l'ordinador.",
    notRunning: "Agent Hub no està en marxa.",
    stopped: "Agent Hub està aturat.",
    notStopped:
      "Agent Hub no s'ha aturat. Torna-ho a provar: agenthub stop\nSi torna a fallar, reinicia l'ordinador.",
    restarted: "Agent Hub s'ha tornat a engegar a {url}",
    opened: "Agent Hub està obert al navegador: {url}",
    openByHand: "Obre aquesta adreça al navegador: {url}",
  },
});
