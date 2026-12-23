// The place of the chats with the AI and no agent. It works like an agent whose folder Agent Hub keeps
// in its own data home, but it is never in the list of agents, and nobody changes or removes it.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { directId, type Agent, type AgentDetail } from "../../../shared/agents.ts";
import type { Services } from "../../services.ts";
import { readLayout } from "./folder.ts";

const instructions = `# A chat with no agent

A person writes to you in the app Agent Hub, with a general question. They may not know computers well.

- Answer in the language of the person, with simple words.
- Answer the question itself. This folder is no project: do not look through it unless the person asks about a file.
- Save what you make for the person in \`exports/\`.
- Each chat is on its own. Keep no notes about the person here.
`;

export const directAgent = (services: Services): Agent => ({
  id: directId,
  name: "Agent Hub",
  folder: join(services.paths.home, "direct-chat"),
  color: "teal",
  icon: "sparkles",
  // The AI that the person chose for everything.
  engine: null,
  trust: "ask",
  backup: false,
  createdAt: new Date(0).toISOString(),
});

// Makes the folder when it is not there. A file that is there stays as it is.
export async function openDirect(services: Services): Promise<Agent> {
  const agent = directAgent(services);
  await mkdir(agent.folder, { recursive: true });
  for (const [name, text] of [
    ["AGENTS.md", instructions],
    ["CLAUDE.md", "@AGENTS.md\n"],
  ] as const)
    await writeFile(join(agent.folder, name), text, { flag: "wx" }).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    });
  return agent;
}

export async function directDetail(services: Services): Promise<AgentDetail> {
  const agent = await openDirect(services);
  return { agent, layout: await readLayout(agent.folder) };
}
