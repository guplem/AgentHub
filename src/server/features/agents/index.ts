import {
  AddAgentBody,
  CreateAgentBody,
  UpdateAgentBody,
  directId,
  type Agent,
  type AgentDefaults,
  type AgentDetail,
  type AgentEntry,
  type AgentTemplateView,
} from "../../../shared/agents.ts";
import { del, get, patch, post } from "../../http/router.ts";
import type { ServerFeature, Services } from "../../services.ts";
import type { FileListing } from "../../../shared/agent-files.ts";
import { seedDemoAgents } from "./demo.ts";
import { directDetail, openDirect } from "./direct.ts";
import { fileResponse, listFiles } from "./files.ts";
import { templateViews } from "./templates/index.ts";
import { agentsKeptIn, createAgentRegistry, type AgentRegistry } from "./registry.ts";

export { folderNameFor } from "./create.ts";
export { directAgent, openDirect } from "./direct.ts";
export { insidePath, realInside } from "./inside.ts";
export { samePath, usualParent, type AgentRegistry } from "./registry.ts";

const registries = new WeakMap<Services, AgentRegistry>();

// The agents, for any server feature: `agentsOf(services).get(id)`. Listen to `agentsChanged`
// (`src/shared/agents.ts`) on `services.bus` to hear when the list changes.
export function agentsOf(services: Services): AgentRegistry {
  let registry = registries.get(services);
  if (registry === undefined) {
    registry = createAgentRegistry(services);
    registries.set(services, registry);
  }
  return registry;
}

// The agent whose folder a request is about: one of the list, or the place of the chats with no agent.
export const mustGetPlace = (services: Services, id: string): Promise<Agent> =>
  id === directId ? openDirect(services) : agentsOf(services).mustGet(id);

// The agents of the other people who share this Agent Hub.
export async function agentsOfOthers(services: Services): Promise<Agent[]> {
  const others = await services.profiles.othersOf(services.profile.id);
  return (await Promise.all(others.map(agentsKeptIn))).flat();
}

export const feature: ServerFeature = {
  name: "agents",
  routes: (services) => {
    const agents = agentsOf(services);
    return [
      get("/api/agents", (): Promise<AgentEntry[]> => agents.entries()),
      get("/api/agents/defaults", (): Promise<AgentDefaults> => agents.defaults()),
      get("/api/agents/templates", async (): Promise<AgentTemplateView[]> =>
        templateViews(await agents.list()),
      ),
      post("/api/agents/add", AddAgentBody, ({ body }): Promise<Agent> => agents.add(body)),
      post("/api/agents/create", CreateAgentBody, ({ body }): Promise<Agent> => agents.create(body)),
      get("/api/agents/:id", ({ params }): Promise<AgentDetail> =>
        params.id === directId ? directDetail(services) : agents.detail(params.id),
      ),
      patch("/api/agents/:id", UpdateAgentBody, ({ params, body }): Promise<Agent> =>
        agents.update(params.id, body),
      ),
      get("/api/agents/:id/files", async ({ params, query }): Promise<FileListing> =>
        listFiles((await mustGetPlace(services, params.id)).folder, query.get("path") ?? ""),
      ),
      get("/api/agents/:id/file", async ({ params, query }): Promise<Response> =>
        fileResponse(
          (await mustGetPlace(services, params.id)).folder,
          query.get("path") ?? "",
          query.get("download") === "1",
        ),
      ),
      del("/api/agents/:id", async ({ params }): Promise<void> => {
        await agents.remove(params.id);
      }),
    ];
  },
  demo: (services) => seedDemoAgents(services, agentsOf(services)),
};
