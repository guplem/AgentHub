// Example agents for `bun run demo`: five folders with files, added to the list.
import { join } from "node:path";
import type { Services } from "../../services.ts";
import { classHelper, gymRoutines } from "./demo-agents.ts";
import { homeRecipes, invoices, knotBracelets } from "./demo-agents-2.ts";
import { tripPlanner } from "./demo-trip.ts";
import { writeFiles } from "./demo-types.ts";
import type { AgentRegistry } from "./registry.ts";

export async function seedDemoAgents(services: Services, registry: AgentRegistry): Promise<void> {
  const parent = join(services.paths.home, "Computer", "Documents", "Agents");
  const agents = [classHelper(), gymRoutines(), homeRecipes(), knotBracelets(), invoices()];
  for (const agent of agents) await writeFiles(join(parent, agent.folder), agent.files);
  // An agent of another computer, which the cloud brought here. The person has not added it yet.
  const trip = tripPlanner();
  await writeFiles(join(services.paths.home, "Computer", "Google Drive", "Agents", trip.folder), trip.files);
  await registry.setDefaultParent(parent);
  for (const agent of agents) {
    const added = await registry.add({
      folder: join(parent, agent.folder),
      name: agent.name,
      color: agent.color,
    });
    await registry.update(added.id, {
      icon: agent.icon,
      ...(agent.engine === undefined ? {} : { engine: agent.engine }),
      ...(agent.trust === undefined ? {} : { trust: agent.trust }),
      ...(agent.backup === undefined ? {} : { backup: agent.backup }),
    });
  }
}
