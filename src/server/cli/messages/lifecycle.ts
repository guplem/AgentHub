import { defineMessages } from "../../platform/texts.ts";

export const messages = defineMessages({
  en: {
    alreadyRunning: "Agent Hub is already running at {url}",
    starting: "Starting Agent Hub…",
    started: "Agent Hub is running at {url}",
    portTaken:
      "Agent Hub cannot start: another program uses port {port}.\nTo use another port, run: agenthub port next",
    notStarted: "Agent Hub did not start. Its log may say why: {log}",
    notRunning: "Agent Hub is not running.",
    stopped: "Agent Hub is stopped.",
    notStopped: "Agent Hub did not stop. Restart the computer to stop it.",
    restarted: "Agent Hub started again at {url}",
    opened: "Agent Hub is open in your browser: {url}",
    openByHand: "Open this address in your browser: {url}",
  },
  es: {
    alreadyRunning: "Agent Hub ya funciona en {url}",
    starting: "Arrancando Agent Hub…",
    started: "Agent Hub funciona en {url}",
    portTaken:
      "Agent Hub no puede arrancar: otro programa usa el puerto {port}.\nPara usar otro puerto, ejecuta: agenthub port next",
    notStarted: "Agent Hub no ha arrancado. Su registro puede decir por qué: {log}",
    notRunning: "Agent Hub no está en marcha.",
    stopped: "Agent Hub está parado.",
    notStopped: "Agent Hub no se ha detenido. Reinicia el ordenador para detenerlo.",
    restarted: "Agent Hub ha vuelto a arrancar en {url}",
    opened: "Agent Hub está abierto en el navegador: {url}",
    openByHand: "Abre esta dirección en el navegador: {url}",
  },
  ca: {
    alreadyRunning: "Agent Hub ja funciona a {url}",
    starting: "S'està engegant Agent Hub…",
    started: "Agent Hub funciona a {url}",
    portTaken:
      "Agent Hub no es pot engegar: un altre programa fa servir el port {port}.\nPer fer servir un altre port, executa: agenthub port next",
    notStarted: "Agent Hub no s'ha engegat. El seu registre pot dir per què: {log}",
    notRunning: "Agent Hub no està en marxa.",
    stopped: "Agent Hub està aturat.",
    notStopped: "Agent Hub no s'ha aturat. Reinicia l'ordinador per aturar-lo.",
    restarted: "Agent Hub s'ha tornat a engegar a {url}",
    opened: "Agent Hub està obert al navegador: {url}",
    openByHand: "Obre aquesta adreça al navegador: {url}",
  },
});
