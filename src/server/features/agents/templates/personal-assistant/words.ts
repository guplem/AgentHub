// The texts of the panel, and the first message. The rest of the assistant is in its language folder.
import type { AgentLanguage } from "../../texts.ts";

export const firstMessage: Readonly<Record<AgentLanguage, string>> = {
  en: "Hi! Let's get to know each other. Ask me a few easy questions, one at a time, and note what you need to help me.",
  es: "¡Hola! Vamos a conocernos. Hazme unas pocas preguntas fáciles, de una en una, y apunta lo que necesites para ayudarme.",
  ca: "Hola! Coneguem-nos una mica. Fes-me unes quantes preguntes fàcils, d'una en una, i apunta el que necessitis per ajudar-me.",
};

export const panelWords: Readonly<Record<AgentLanguage, Readonly<Record<string, string>>>> = {
  en: {
    title: "Home",
    hi: "Hello!",
    calm: "Nothing noted for now",
    helloTitle: "Let's get to know each other",
    helloText: "Five minutes of talk, and I can start to help you. You can skip any question.",
    helloButton: "Start",
    upcoming: "Coming up",
    tasks: "To do",
    waiting: "Waiting for a reply",
    planButton: "Plan my week",
    planAsk: "Let's plan my week.",
    rememberButton: "Remember something",
    rememberAsk: "Remember this: ",
  },
  es: {
    title: "Inicio",
    hi: "¡Hola!",
    calm: "Nada apuntado por ahora",
    helloTitle: "Vamos a conocernos",
    helloText: "Cinco minutos de charla y ya puedo empezar a ayudarte. Puedes saltarte cualquier pregunta.",
    helloButton: "Empezar",
    upcoming: "Próximamente",
    tasks: "Por hacer",
    waiting: "Esperando respuesta",
    planButton: "Planificar mi semana",
    planAsk: "Vamos a planificar mi semana.",
    rememberButton: "Recordar algo",
    rememberAsk: "Recuerda esto: ",
  },
  ca: {
    title: "Inici",
    hi: "Hola!",
    calm: "Res apuntat per ara",
    helloTitle: "Coneguem-nos",
    helloText: "Cinc minuts de xerrada i ja et puc començar a ajudar. Pots saltar qualsevol pregunta.",
    helloButton: "Començar",
    upcoming: "Properament",
    tasks: "Per fer",
    waiting: "Esperant resposta",
    planButton: "Planificar la setmana",
    planAsk: "Planifiquem la meva setmana.",
    rememberButton: "Recordar una cosa",
    rememberAsk: "Recorda això: ",
  },
};
