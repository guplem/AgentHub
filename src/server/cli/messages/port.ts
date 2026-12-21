import { defineMessages } from "../../platform/texts.ts";

export const messages = defineMessages({
  en: {
    current: "Agent Hub uses port {port}. Its address is {url}",
    fromEnv: "The variable AGENTHUB_PORT chooses this port. To change it, set another number there.",
    usage: "Type a number from 1024 to 65535, or: agenthub port next",
    taken: "Another program uses port {port}. Choose another number, or run: agenthub port next",
    noneFree: "No free port was found after {port}. Close some programs and try again.",
    saved: "Agent Hub now uses port {port}. Its new address is {url}",
    restarting: "Agent Hub starts again on the new port. Open {url} in a moment.",
    stoppedForPort: "Agent Hub stops now. Start it again to use the new port: agenthub run",
    startToUse: "Start Agent Hub to use it: agenthub run",
  },
  es: {
    current: "Agent Hub usa el puerto {port}. Su dirección es {url}",
    fromEnv: "La variable AGENTHUB_PORT elige este puerto. Para cambiarlo, pon allí otro número.",
    usage: "Escribe un número de 1024 a 65535, o: agenthub port next",
    taken: "Otro programa usa el puerto {port}. Elige otro número, o ejecuta: agenthub port next",
    noneFree: "No hay ningún puerto libre después del {port}. Cierra algunos programas y vuelve a probar.",
    saved: "Agent Hub usa ahora el puerto {port}. Su nueva dirección es {url}",
    restarting: "Agent Hub vuelve a arrancar en el nuevo puerto. Abre {url} en un momento.",
    stoppedForPort: "Agent Hub se detiene ahora. Vuelve a arrancarlo para usar el nuevo puerto: agenthub run",
    startToUse: "Arranca Agent Hub para usarlo: agenthub run",
  },
  ca: {
    current: "Agent Hub fa servir el port {port}. La seva adreça és {url}",
    fromEnv: "La variable AGENTHUB_PORT tria aquest port. Per canviar-lo, posa-hi un altre número.",
    usage: "Escriu un número de 1024 a 65535, o: agenthub port next",
    taken: "Un altre programa fa servir el port {port}. Tria un altre número, o executa: agenthub port next",
    noneFree: "No hi ha cap port lliure després del {port}. Tanca alguns programes i torna-ho a provar.",
    saved: "Agent Hub fa servir ara el port {port}. La seva nova adreça és {url}",
    restarting: "Agent Hub torna a engegar-se al nou port. Obre {url} d'aquí a un moment.",
    stoppedForPort: "Agent Hub s'atura ara. Torna a engegar-lo per fer servir el nou port: agenthub run",
    startToUse: "Engega Agent Hub per fer-lo servir: agenthub run",
  },
});
