import { defineMessages } from "../../platform/texts.ts";

export const messages = defineMessages({
  en: {
    running: "Agent Hub is running at {url}",
    secondInstance: "Agent Hub is already running. Open {url} in your browser.",
    portTaken:
      "Agent Hub cannot start: another program uses port {port}.\nClose that program, or choose another port with: agenthub port next",
    failed: "Agent Hub could not start: {reason}",
    lockLost: "Another Agent Hub took over this data folder, so this one stops.",
  },
  es: {
    running: "Agent Hub funciona en {url}",
    secondInstance: "Agent Hub ya está en marcha. Abre {url} en el navegador.",
    portTaken:
      "Agent Hub no puede arrancar: otro programa usa el puerto {port}.\nCierra ese programa, o elige otro puerto con: agenthub port next",
    failed: "Agent Hub no ha podido arrancar: {reason}",
    lockLost: "Otro Agent Hub ha tomado esta carpeta de datos, así que este se detiene.",
  },
  ca: {
    running: "Agent Hub funciona a {url}",
    secondInstance: "Agent Hub ja està en marxa. Obre {url} al navegador.",
    portTaken:
      "Agent Hub no pot arrencar: un altre programa fa servir el port {port}.\nTanca aquell programa, o tria un altre port amb: agenthub port next",
    failed: "Agent Hub no ha pogut arrencar: {reason}",
    lockLost: "Un altre Agent Hub ha agafat aquesta carpeta de dades, així que aquest s'atura.",
  },
});
