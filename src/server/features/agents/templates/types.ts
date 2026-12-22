import type { AgentColor } from "../../../../shared/agent-colors.ts";
import type { AgentIcon } from "../../../../shared/agents.ts";
import type { AgentFiles } from "../create.ts";
import type { AgentLanguage } from "../texts.ts";

type ByLanguage<T> = Readonly<Record<AgentLanguage, T>>;

// A ready-made agent: a folder of files, in each language, that the person can start from.
export interface AgentTemplate {
  // Never change it: the folders made from the template carry it.
  readonly id: string;
  readonly icon: AgentIcon;
  readonly color: AgentColor;
  // What the person reads before they choose it. `name` is also the first name of the agent.
  readonly card: ByLanguage<{ readonly name: string; readonly text: string }>;
  // The message that waits, not sent, in the first chat.
  readonly firstMessage: ByLanguage<string>;
  // Finds an agent of this kind that the person made in another way, by its name or instructions.
  readonly lookAlike: RegExp;
  // AGENTS.md may hold the blanks `{{name}}`, `{{skills}}` (the list that Agent Hub keeps) and
  // `{{panel}}` (how to make a panel).
  readonly files: ByLanguage<AgentFiles>;
}
