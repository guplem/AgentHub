// The list of agents that Agent Hub knows, kept in the `agents` store. Removing an agent only takes
// it off the list: its folder stays on the computer.
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { z } from "zod";
import { agentColors, type AgentColor } from "../../../shared/agent-colors.ts";
import {
  Agent,
  agentsChanged,
  type AddAgentBody,
  type AgentDefaults,
  type AgentDetail,
  type AgentEntry,
  type AgentError,
  type CreateAgentBody,
  type UpdateAgentBody,
} from "../../../shared/agents.ts";
import { mainProfile } from "../../../shared/profiles.ts";
import { inBackupFolder } from "../../../shared/protection.ts";
import { HttpError } from "../../http/router.ts";
import { nameKey } from "../../platform/same-name.ts";
import type { Services } from "../../services.ts";
import { readJsonTolerant } from "../../state/files.ts";
import type { AgentHubPaths } from "../../state/paths.ts";
import type { JsonStore } from "../../state/store.ts";
import { documentsFolder } from "../folders/index.ts";
import { folderNameFor, newAgentFiles, writeNewAgent } from "./create.ts";
import { exists, isFolder, readLayout, warningsOf } from "./folder.ts";
import { syncAgentFolder } from "./sync.ts";
import { templateFiles, templateOf } from "./templates/index.ts";

const AgentsState = z.object({
  agents: z.array(Agent),
  // The last place where the person made an agent, offered again for the next one.
  parent: z.string().nullable(),
  // True once the person chose where their agents live. One agent made somewhere else changes nothing.
  chosen: z.boolean().default(false),
});
type AgentsState = z.infer<typeof AgentsState>;

const statusOf: Readonly<Record<AgentError, number>> = {
  "not-found": 404,
  "folder-missing": 400,
  "not-a-folder": 400,
  "already-added": 409,
  "name-taken": 409,
  "too-broad": 400,
  "cannot-write": 500,
  "not-allowed": 403,
  "inside-backup": 409,
};

// An error answer whose message is the reason code, so the page shows its own text for it.
export function agentError(reason: AgentError): HttpError {
  return new HttpError(statusOf[reason], reason);
}

// True when two paths name the same folder. Windows and a Mac see no difference between capitals.
export function samePath(a: string, b: string): boolean {
  return nameKey(resolve(a)) === nameKey(resolve(b));
}

// The first colour that no agent wears yet, so new agents look different from each other.
function freeColor(agents: readonly Agent[]): AgentColor {
  const used = new Set(agents.map((agent) => agent.color));
  return (
    agentColors.find((color) => !used.has(color)) ?? agentColors[agents.length % agentColors.length] ?? "blue"
  );
}

export interface AgentRegistry {
  readonly list: () => Promise<Agent[]>;
  readonly get: (id: string) => Promise<Agent | null>;
  // Like `get`, but a missing agent is the error answer `not-found`.
  readonly mustGet: (id: string) => Promise<Agent>;
  readonly entries: () => Promise<AgentEntry[]>;
  // One agent with what its folder holds. Brings its skill pointers and skills list in step first.
  readonly detail: (id: string) => Promise<AgentDetail>;
  readonly add: (body: AddAgentBody) => Promise<Agent>;
  readonly create: (body: CreateAgentBody) => Promise<Agent>;
  readonly update: (id: string, body: UpdateAgentBody) => Promise<Agent>;
  readonly remove: (id: string) => Promise<void>;
  readonly defaults: () => Promise<AgentDefaults>;
  // The person chose where their agents live. Null goes back to the usual folder.
  readonly setHome: (parent: string | null) => Promise<void>;
  // Remembers where new agents go, such as a demo folder.
  readonly setDefaultParent: (parent: string) => Promise<void>;
}

const none = (): AgentsState => ({ agents: [], parent: null, chosen: false });

const storeOf = (services: Services): JsonStore<AgentsState> => services.store("agents", AgentsState, none);

// The agents of another profile. This one only reads.
export async function agentsKeptIn(paths: AgentHubPaths): Promise<Agent[]> {
  const found = await readJsonTolerant(paths.stateFile("agents"));
  const parsed = AgentsState.safeParse(found.ok ? found.value : null);
  return parsed.success ? parsed.data.agents : [];
}

// In Documents, one folder for each profile. The demo keeps to its own computer.
export async function usualParent({ profile, main, engines }: Services): Promise<string> {
  const invented = engines.fake && profile.id !== mainProfile ? (await storeOf(main).read()).parent : null;
  return join(invented === null ? await documentsFolder() : dirname(invented), profile.agentsFolder);
}

export function createAgentRegistry(services: Services): AgentRegistry {
  const store = storeOf(services);

  const entries = async (): Promise<AgentEntry[]> => {
    const { agents } = await store.read();
    return Promise.all(agents.map(async (agent) => ({ agent, warnings: await warningsOf(agent.folder) })));
  };
  const announce = async (): Promise<void> => {
    services.bus.publish(agentsChanged, { agents: await entries() });
  };
  const get = async (id: string): Promise<Agent | null> =>
    (await store.read()).agents.find((agent) => agent.id === id) ?? null;
  const mustGet = async (id: string): Promise<Agent> => {
    const agent = await get(id);
    if (agent === null) throw agentError("not-found");
    return agent;
  };

  // Puts a new agent in the list, unless its folder is there already.
  const insert = async (make: (agents: readonly Agent[]) => Agent): Promise<Agent> => {
    const added: { agent?: Agent } = {};
    await store.update((state) => {
      const agent = make(state.agents);
      if (state.agents.some((other) => samePath(other.folder, agent.folder)))
        throw agentError("already-added");
      added.agent = agent;
      return { ...state, agents: [...state.agents, agent] };
    });
    if (added.agent === undefined) throw agentError("cannot-write");
    await syncAgentFolder(added.agent.folder);
    await announce();
    return added.agent;
  };

  const newAgent = (fields: Pick<Agent, "name" | "folder" | "color" | "icon">): Agent => ({
    id: crypto.randomUUID(),
    ...fields,
    engine: null,
    trust: "ask",
    backup: true,
    createdAt: services.now().toISOString(),
  });

  return {
    list: async () => (await store.read()).agents,
    get,
    mustGet,
    entries,
    detail: async (id) => {
      const agent = await mustGet(id);
      if (await isFolder(agent.folder)) await syncAgentFolder(agent.folder);
      return { agent, layout: await readLayout(agent.folder) };
    },
    add: async (body) => {
      const folder = resolve(body.folder);
      if (inBackupFolder(folder)) throw agentError("inside-backup");
      if (!(await isFolder(folder)))
        throw agentError((await exists(folder)) ? "not-a-folder" : "folder-missing");
      // The home folder or the top of a drive holds everything: it cannot be one agent.
      if (samePath(folder, homedir()) || dirname(folder) === folder) throw agentError("too-broad");
      return insert((agents) =>
        newAgent({
          name: body.name ?? (basename(folder) || folder),
          folder,
          color: body.color ?? freeColor(agents),
          icon: "bot",
        }),
      );
    },
    create: async (body) => {
      const template = body.template === undefined ? null : templateOf(body.template);
      if (body.template !== undefined && template === null) throw new HttpError(400, "unknown-template");
      const parent = resolve(body.parent);
      const folder = join(parent, folderNameFor(body.name));
      if (inBackupFolder(folder)) throw agentError("inside-backup");
      if ((await store.read()).agents.some((agent) => samePath(agent.folder, folder))) {
        throw agentError("name-taken");
      }
      const written = await writeNewAgent(
        folder,
        template === null ? newAgentFiles(body) : templateFiles(template, body),
      );
      if (!written.ok)
        throw agentError(written.reason === "folder-not-empty" ? "name-taken" : written.reason);
      await store.update((state) => (state.chosen ? state : { ...state, parent }));
      return insert(() => ({
        ...newAgent({
          name: body.name,
          folder,
          color: body.color,
          icon: body.icon ?? template?.icon ?? "bot",
        }),
        ...(template === null ? {} : { firstMessage: template.firstMessage[body.language] }),
      }));
    },
    update: async (id, body) => {
      const changed: { agent?: Agent } = {};
      await store.update((state) => ({
        ...state,
        agents: state.agents.map((agent) => {
          if (agent.id !== id) return agent;
          const next: Agent = { ...agent };
          if (body.name !== undefined) next.name = body.name;
          if (body.color !== undefined) next.color = body.color;
          if (body.icon !== undefined) next.icon = body.icon;
          if (body.engine !== undefined) next.engine = body.engine;
          if (body.trust !== undefined) next.trust = body.trust;
          if (body.backup !== undefined) next.backup = body.backup;
          changed.agent = next;
          return next;
        }),
      }));
      if (changed.agent === undefined) throw agentError("not-found");
      await announce();
      return changed.agent;
    },
    remove: async (id) => {
      const before = await store.read();
      if (!before.agents.some((agent) => agent.id === id)) throw agentError("not-found");
      await store.update((state) => ({ ...state, agents: state.agents.filter((agent) => agent.id !== id) }));
      await announce();
    },
    defaults: async () => ({ parent: (await store.read()).parent ?? (await usualParent(services)) }),
    setHome: async (parent) => {
      await store.update((state) => ({ ...state, parent, chosen: parent !== null }));
    },
    setDefaultParent: async (parent) => {
      await store.update((state) => ({ ...state, parent }));
    },
  };
}
