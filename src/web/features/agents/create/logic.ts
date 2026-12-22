// The logic of creating and adding an agent, with no React.
import type { AgentColor } from "../../../../shared/agent-colors.ts";
import {
  agentErrors,
  type AgentError,
  type AgentIcon,
  type AgentTemplateView,
} from "../../../../shared/agents.ts";
import { ApiRequestError } from "../../../app/api.ts";

export interface Idea {
  readonly key: "Class" | "Gym" | "Recipes" | "Bracelets" | "Invoices" | "Exams" | "Appointments";
  readonly icon: AgentIcon;
  readonly color: AgentColor;
}

// The example ideas of `docs/product.md`. No medical diagnosis.
export const ideas: readonly Idea[] = [
  { key: "Class", icon: "graduation-cap", color: "blue" },
  { key: "Gym", icon: "dumbbell", color: "green" },
  { key: "Recipes", icon: "chef-hat", color: "orange" },
  { key: "Bracelets", icon: "gem", color: "pink" },
  { key: "Invoices", icon: "receipt", color: "purple" },
  { key: "Exams", icon: "book", color: "teal" },
  { key: "Appointments", icon: "calendar", color: "yellow" },
];

// The ready-made agent to suggest: the first one that the person does not have.
export function suggestedTemplate(templates: readonly AgentTemplateView[]): AgentTemplateView | null {
  return templates.find((template) => !template.have) ?? null;
}

// The text key for a failed call to the agents API.
export function errorKey(failure: unknown): `error-${AgentError}` | "error-other" {
  if (!(failure instanceof ApiRequestError)) return "error-other";
  const reason = agentErrors.find((item) => item === failure.message);
  return reason === undefined ? "error-other" : `error-${reason}`;
}

// The folder that a new agent will get, as the server makes it: `<parent>/<name>`, shown before
// the person creates it. Uses the separator of the parent's path.
export function newFolderPreview(parent: string, name: string): string {
  const separator = parent.includes("\\") && !parent.includes("/") ? "\\" : "/";
  const clean = name
    .replace(/[<>:"/\\|?*]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[. ]+|[. ]+$/g, "");
  const trimmed = parent.endsWith(separator) ? parent.slice(0, -1) : parent;
  return `${trimmed}${separator}${clean === "" ? "…" : clean}`;
}
