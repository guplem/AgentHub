import { defineMessages } from "../../platform/texts.ts";

export const messages = defineMessages({
  en: {
    current: "Agent Hub uses port {port}: {url}",
    fromEnv: "The variable AGENTHUB_PORT sets this port. Change it there.",
    usage: "Use: agenthub port, agenthub port next, or agenthub port <number from 1024 to 65535>",
    taken: "Port {port} is taken by another program. Choose another one, or run: agenthub port next",
    noneFree: "No free port was found after {port}. Close some programs and try again.",
    saved: "Agent Hub now uses port {port}. The new address is {url}",
    restarting: "Agent Hub starts again on the new port.",
    restartLater: "Start Agent Hub again to use it: agenthub restart",
  },
  es: {
    current: "Agent Hub usa el puerto {port}: {url}",
    fromEnv: "La variable AGENTHUB_PORT fija este puerto. Cámbialo allí.",
    usage: "Uso: agenthub port, agenthub port next, o agenthub port <número de 1024 a 65535>",
    taken: "Otro programa usa el puerto {port}. Elige otro, o ejecuta: agenthub port next",
    noneFree: "No hay ningún puerto libre después del {port}. Cierra algunos programas y vuelve a probar.",
    saved: "Agent Hub usa ahora el puerto {port}. La nueva dirección es {url}",
    restarting: "Agent Hub vuelve a arrancar en el nuevo puerto.",
    restartLater: "Vuelve a arrancar Agent Hub para usarlo: agenthub restart",
  },
  ca: {
    current: "Agent Hub fa servir el port {port}: {url}",
    fromEnv: "La variable AGENTHUB_PORT fixa aquest port. Canvia'l allà.",
    usage: "Ús: agenthub port, agenthub port next, o agenthub port <número de 1024 a 65535>",
    taken: "Un altre programa fa servir el port {port}. Tria'n un altre, o executa: agenthub port next",
    noneFree: "No hi ha cap port lliure després del {port}. Tanca alguns programes i torna-ho a provar.",
    saved: "Agent Hub fa servir ara el port {port}. La nova adreça és {url}",
    restarting: "Agent Hub torna a engegar-se al nou port.",
    restartLater: "Torna a engegar Agent Hub per fer-lo servir: agenthub restart",
  },
});
