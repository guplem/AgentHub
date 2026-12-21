import { defineMessages } from "./i18n/define.ts";

export const messages = defineMessages({
  en: {
    appName: "Agent Hub",
    navigation: "Main menu",
    connecting: "Connecting to your computer…",
    connected: "Connected to your computer",
    reconnecting: "Trying to reach your computer…",
    notFoundTitle: "This page does not exist",
    notFoundText: "The address may be old. Go back to your agents.",
    notFoundAction: "Go to my agents",
    navCount: "{count} new",
  },
  es: {
    appName: "Agent Hub",
    navigation: "Menú principal",
    connecting: "Conectando con tu ordenador…",
    connected: "Conectado a tu ordenador",
    reconnecting: "Intentando conectar con tu ordenador…",
    notFoundTitle: "Esta página no existe",
    notFoundText: "Puede que la dirección sea antigua. Vuelve a tus agentes.",
    notFoundAction: "Ir a mis agentes",
    navCount: "{count} nuevos",
  },
  ca: {
    appName: "Agent Hub",
    navigation: "Menú principal",
    connecting: "Connectant amb el teu ordinador…",
    connected: "Connectat al teu ordinador",
    reconnecting: "Intentant connectar amb el teu ordinador…",
    notFoundTitle: "Aquesta pàgina no existeix",
    notFoundText: "Potser l'adreça és antiga. Torna als teus agents.",
    notFoundAction: "Ves als meus agents",
    navCount: "{count} de nous",
  },
});
