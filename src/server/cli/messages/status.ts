import { defineMessages } from "../../platform/texts.ts";

export const messages = defineMessages({
  en: {
    running: "Agent Hub is running at {url} (version {version}).",
    idle: "No agent is working now.",
    working: "An agent is working.",
    needsYou: "An agent needs you. Open Agent Hub to answer.",
    starting: "Agent Hub is starting. Try again in a moment.",
    portTaken:
      "Agent Hub is not running: another program uses port {port}.\nTo use another port, run: agenthub port next",
    portTakenEnv:
      "Agent Hub is not running: another program uses port {port}.\nThe variable AGENTHUB_PORT chooses this port: set another number there.",
    stopped: "Agent Hub is not running. To start it, run: agenthub start",
  },
  es: {
    running: "Agent Hub está en marcha en {url} (versión {version}).",
    idle: "Ningún agente está trabajando ahora.",
    working: "Un agente está trabajando.",
    needsYou: "Un agente te necesita. Abre Agent Hub para responder.",
    starting: "Agent Hub está arrancando. Vuelve a intentarlo en un momento.",
    portTaken:
      "Agent Hub no está en marcha: otro programa usa el puerto {port}.\nPara usar otro puerto, ejecuta: agenthub port next",
    portTakenEnv:
      "Agent Hub no está en marcha: otro programa usa el puerto {port}.\nLa variable AGENTHUB_PORT elige este puerto: pon allí otro número.",
    stopped: "Agent Hub no está en marcha. Para arrancarlo, ejecuta: agenthub start",
  },
  ca: {
    running: "Agent Hub funciona a {url} (versió {version}).",
    idle: "Cap agent no treballa ara.",
    working: "Un agent està treballant.",
    needsYou: "Un agent et necessita. Obre Agent Hub per respondre.",
    starting: "Agent Hub s'està engegant. Torna-ho a provar d'aquí a un moment.",
    portTaken:
      "Agent Hub no està en marxa: un altre programa fa servir el port {port}.\nPer fer servir un altre port, executa: agenthub port next",
    portTakenEnv:
      "Agent Hub no està en marxa: un altre programa fa servir el port {port}.\nLa variable AGENTHUB_PORT tria aquest port: posa-hi un altre número.",
    stopped: "Agent Hub no està en marxa. Per engegar-lo, executa: agenthub start",
  },
});
