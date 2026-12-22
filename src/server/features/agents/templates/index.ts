// The ready-made agents. Each one is a folder here: add yours to the list.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { AgentTemplateView } from "../../../../shared/agents.ts";
import type { AgentFiles } from "../create.ts";
import { panelRules, skillsList } from "../sections.ts";
import type { AgentLanguage } from "../texts.ts";
import { personalAssistant } from "./personal-assistant/index.ts";
import type { AgentTemplate } from "./types.ts";

// The first one that the person does not have yet is the one that Agent Hub suggests.
export const templates: readonly AgentTemplate[] = [personalAssistant];

export function templateOf(id: string): AgentTemplate | null {
  return templates.find((template) => template.id === id) ?? null;
}

// Says which template a folder came from, in any language, also after a restore from a backup.
const markOf = (template: AgentTemplate): string => `<!-- agenthub:template:${template.id} -->`;

// The files of a new agent made from a template.
export function templateFiles(
  template: AgentTemplate,
  { name, language }: { readonly name: string; readonly language: AgentLanguage },
): AgentFiles {
  const files = template.files[language];
  const blanks: Readonly<Record<string, string>> = {
    name,
    skills: skillsList(language),
    panel: panelRules(language),
  };
  // One pass, so a name that looks like a blank stays as the person wrote it.
  const instructions = (files["AGENTS.md"] ?? "").replace(
    /\{\{(\w+)\}\}/g,
    (blank, key: string) => blanks[key] ?? blank,
  );
  return {
    ...files,
    "AGENTS.md": `${instructions.trimEnd()}\n\n${markOf(template)}\n`,
    "CLAUDE.md": "@AGENTS.md\n",
  };
}

async function instructionsIn(folder: string): Promise<string> {
  for (const name of ["AGENTS.md", "CLAUDE.md"]) {
    const text = await readFile(join(folder, name), "utf8").catch(() => null);
    if (text !== null) return text;
  }
  return "";
}

// An agent says what it is at the top of its instructions. Further down, the words can mean anything.
const topOf = (text: string): string => text.slice(0, 1500);

// Each template, and whether the person already has an agent like it.
export async function templateViews(
  agents: readonly { readonly name: string; readonly folder: string }[],
): Promise<AgentTemplateView[]> {
  const known = await Promise.all(
    agents.map(async ({ name, folder }) => ({ name, text: await instructionsIn(folder) })),
  );
  return templates.map((template) => ({
    id: template.id,
    icon: template.icon,
    color: template.color,
    card: template.card,
    have: known.some(
      ({ name, text }) =>
        text.includes(markOf(template)) ||
        template.lookAlike.test(name) ||
        template.lookAlike.test(topOf(text)),
    ),
  }));
}
