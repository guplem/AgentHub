import { defineMessages } from "../../platform/texts.ts";

export const messages = defineMessages({
  en: {
    none: "No profile has a password.",
    usage: "Type: agenthub password remove, and then the name of the profile. With a password: {names}",
    removed: "The password of {name} is gone. Open Agent Hub again.",
  },
  es: {
    none: "Ningún perfil tiene contraseña.",
    usage: "Escribe: agenthub password remove, y después el nombre del perfil. Con contraseña: {names}",
    removed: "{name} ya no tiene contraseña. Vuelve a abrir Agent Hub.",
  },
  ca: {
    none: "Cap perfil no té contrasenya.",
    usage: "Escriu: agenthub password remove, i després el nom del perfil. Amb contrasenya: {names}",
    removed: "{name} ja no té contrasenya. Torna a obrir Agent Hub.",
  },
});
