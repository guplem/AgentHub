import { defineMessages } from "../../../app/i18n/index.ts";

// What the files tab writes in a new chat for the person. Each text of a chat ends where the person goes
// on, and its first sentence names the chat.
export const changeMessages = defineMessages({
  en: {
    change: "Change",
    changeNamed: "Change: {name}",
    newSkill: "New procedure",
    askNewSkill:
      "I want to make a new procedure. Ask me what you need to know before you make it.\n\nIt is for: ",
    askAbout:
      "I want to change how you behave. Write it in your instructions, so that it is always like this.\n\nFrom now on: ",
    askSkill: "I want to change the procedure “{name}”.\n\nFrom now on: ",
    askMemory:
      "I want to change something that you remember. Correct it in your memory.\n\nWhat I want to change: ",
    askPanel: "I want to change your panel.\n\nI would like: ",
  },
  es: {
    change: "Cambiar",
    changeNamed: "Cambiar: {name}",
    newSkill: "Nuevo procedimiento",
    askNewSkill:
      "Quiero crear un procedimiento nuevo. Pregúntame lo que necesites saber antes de crearlo.\n\nSirve para: ",
    askAbout:
      "Quiero cambiar cómo te comportas. Apúntalo en tus instrucciones para que sea siempre así.\n\nDe ahora en adelante: ",
    askSkill: "Quiero cambiar el procedimiento «{name}».\n\nDe ahora en adelante: ",
    askMemory: "Quiero cambiar algo que recuerdas. Corrígelo en tu memoria.\n\nLo que quiero cambiar: ",
    askPanel: "Quiero cambiar tu panel.\n\nMe gustaría: ",
  },
  ca: {
    change: "Canvia",
    changeNamed: "Canvia: {name}",
    newSkill: "Procediment nou",
    askNewSkill:
      "Vull crear un procediment nou. Pregunta'm el que necessitis saber abans de crear-lo.\n\nServeix per a: ",
    askAbout:
      "Vull canviar com et comportes. Apunta-ho a les teves instruccions perquè sigui sempre així.\n\nD'ara endavant: ",
    askSkill: "Vull canviar el procediment «{name}».\n\nD'ara endavant: ",
    askMemory: "Vull canviar una cosa que recordes. Corregeix-la a la teva memòria.\n\nEl que vull canviar: ",
    askPanel: "Vull canviar el teu panell.\n\nM'agradaria: ",
  },
});
