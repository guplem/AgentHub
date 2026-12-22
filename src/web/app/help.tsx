import type { ReactNode } from "react";
import { defineMessages } from "./i18n/define.ts";
import { useT } from "./i18n/index.ts";
import { Link } from "./router.tsx";
import { Icon } from "./ui/Icon.tsx";

// The help pages, each named by the question that it answers, in the order of the list.
export const helpTopics = ["agent", "folder", "good", "phone", "backups", "red", "ai", "privacy"] as const;
export type HelpTopic = (typeof helpTopics)[number];

export const helpPath = (topic: HelpTopic): string => `/help/${topic}`;

export const helpTitles = defineMessages({
  en: {
    agent: "What is an agent?",
    folder: "What is in an agent's folder?",
    good: "How do I make a good agent?",
    phone: "How do I use it from my phone?",
    backups: "What do backups do?",
    red: "Something is red. What do I do?",
    ai: "What is the AI program, and what does it cost?",
    privacy: "Who can see my things?",
  },
  es: {
    agent: "¿Qué es un agente?",
    folder: "¿Qué hay en la carpeta de un agente?",
    good: "¿Cómo hago un buen agente?",
    phone: "¿Cómo lo uso desde el móvil?",
    backups: "¿Para qué sirven las copias de seguridad?",
    red: "Hay algo en rojo. ¿Qué hago?",
    ai: "¿Qué es el programa de IA y cuánto cuesta?",
    privacy: "¿Quién puede ver mis cosas?",
  },
  ca: {
    agent: "Què és un agent?",
    folder: "Què hi ha a la carpeta d'un agent?",
    good: "Com faig un bon agent?",
    phone: "Com el faig servir des del mòbil?",
    backups: "Per a què serveixen les còpies de seguretat?",
    red: "Hi ha una cosa en vermell. Què faig?",
    ai: "Què és el programa d'IA i quant costa?",
    privacy: "Qui pot veure les meves coses?",
  },
});

// A quiet link to one help page, for a screen where a person may be lost.
export function HelpLink({ topic }: { readonly topic: HelpTopic }): ReactNode {
  const t = useT(helpTitles);
  return (
    <Link to={helpPath(topic)} className="help-link">
      <Icon name="help" size={20} />
      <span>{t(topic)}</span>
    </Link>
  );
}
