// The parts of an AGENTS.md that every agent of Agent Hub has: how to make a panel, and its skills.
import { skillsBlock } from "./skill-text.ts";
import { agentTexts, type AgentLanguage } from "./texts.ts";

export function panelRules(language: AgentLanguage): string {
  return [
    ...agentTexts[language].panelRules.map((line) => `- ${line}`),
    "",
    "```html",
    "<!doctype html>",
    `<html lang="${language}">`,
    '<head><meta charset="utf-8"><link rel="stylesheet" href="agent-hub/theme.css"></head>',
    "```",
  ].join("\n");
}

// The list of the skills, empty: Agent Hub fills it from the `skills/` folder.
export function skillsList(language: AgentLanguage): string {
  return [agentTexts[language].skillsNote, "", skillsBlock([])].join("\n");
}
