// The personal assistant: it remembers the person, plans with them and keeps track of what is pending.
// Its instructions carry over the substance of Eva's prompts (guplem/eva, MIT), without what only Eva has.
import type { AgentFiles } from "../../create.ts";
import type { AgentLanguage } from "../../texts.ts";
import type { AgentTemplate } from "../types.ts";
import { ca } from "./ca/index.ts";
import { en } from "./en/index.ts";
import { es } from "./es/index.ts";
import panelSource from "./panel.html" with { type: "text" };
import { firstMessage, panelWords } from "./words.ts";

// TypeScript types an `.html` import as a page. Bun gives its text.
const panel = panelSource as unknown as string;

const noData = { met: false, focus: "", upcoming: [], tasks: [], waiting: [] };

function filesIn(language: AgentLanguage, own: AgentFiles): AgentFiles {
  const words: Readonly<Record<string, string>> = {
    ...panelWords[language],
    language,
    helloAsk: firstMessage[language],
  };
  return {
    ...own,
    "memory/panel.json": `${JSON.stringify(noData, null, 2)}\n`,
    "index.html": panel.replace(/\{\{(\w+)\}\}/g, (blank, key: string) => words[key] ?? blank),
  };
}

export const personalAssistant: AgentTemplate = {
  id: "personal-assistant",
  icon: "bot",
  color: "teal",
  card: {
    en: {
      name: "Personal assistant",
      text: "It gets to know you, remembers what you tell it, and helps you plan and keep track of things.",
    },
    es: {
      name: "Asistente personal",
      text: "Te va conociendo, recuerda lo que le cuentas y te ayuda a planificar y a no olvidar nada.",
    },
    ca: {
      name: "Assistent personal",
      text: "Et va coneixent, recorda el que li expliques i t'ajuda a planificar i a no oblidar res.",
    },
  },
  firstMessage,
  lookAlike: /personal assistant|asistente personal|assistent personal/i,
  files: { en: filesIn("en", en), es: filesIn("es", es), ca: filesIn("ca", ca) },
};
