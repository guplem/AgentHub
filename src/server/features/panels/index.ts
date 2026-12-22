import {
  OpenPanelBody,
  panelErrors,
  panelPrefix,
  panelsChanged,
  PanelTokenBody,
  type PanelAddress,
} from "../../../shared/panels.ts";
import { HttpError, post } from "../../http/router.ts";
import type { ServerFeature, Services } from "../../services.ts";
import { agentsOf } from "../agents/index.ts";
import { panelFile } from "./find.ts";
import { markOf, panelReads } from "./reads.ts";
import { servePanel } from "./serve.ts";
import { panelLifeMs, panelTokens, type PanelTokens } from "./tokens.ts";

// The agents' own panels (`src/shared/panels.ts`): a token opens one, and an open panel hears when a
// file that it read changed.

const lookMs = 1_000;

interface Running {
  readonly tokens: PanelTokens;
  readonly timer: ReturnType<typeof setInterval>;
}
const running = new WeakMap<Services, Running>();

function tokensOf(services: Services): PanelTokens {
  const found = running.get(services);
  if (found === undefined) throw new Error("The panels feature has not started.");
  return found.tokens;
}

// Tells the pages, once per agent, that a panel shows old data.
async function look(services: Services, tokens: PanelTokens): Promise<void> {
  const changed = new Set<string>();
  // Each file is looked at once per round, so two pages with the same panel hear one change.
  const marks = new Map<string, Promise<string>>();
  for (const panel of tokens.list()) {
    const agent = await agentsOf(services).get(panel.agentId);
    if (agent === null) continue;
    const markNow = (name: string): Promise<string> => {
      const key = `${agent.id}/${name}`;
      const mark = marks.get(key) ?? panelFile(agent.folder, name).then(markOf);
      marks.set(key, mark);
      return mark;
    };
    if (await panel.reads.changed(markNow)) changed.add(agent.id);
  }
  for (const agentId of changed) services.bus.publish(panelsChanged, { agentId });
}

export const feature: ServerFeature = {
  name: "panels",
  start: (services) => {
    const tokens = panelTokens(() => services.now().getTime());
    let looking = false;
    const timer = setInterval(() => {
      if (looking || tokens.list().length === 0) return;
      looking = true;
      void look(services, tokens)
        .catch(() => undefined)
        .finally(() => {
          looking = false;
        });
    }, lookMs);
    timer.unref();
    running.set(services, { tokens, timer });
  },
  stop: (services) => {
    clearInterval(running.get(services)?.timer);
    running.delete(services);
  },
  routes: (services) => {
    const tokens = tokensOf(services);
    return [
      post(
        "/api/agents/:id/panel",
        OpenPanelBody,
        async ({ params, body, request }): Promise<PanelAddress> => {
          const agent = await agentsOf(services).mustGet(params.id);
          if ((await panelFile(agent.folder, "index.html")) === null)
            throw new HttpError(404, panelErrors[0]);
          const { token } = tokens.open({
            agentId: agent.id,
            theme: body.theme,
            scale: body.scale,
            reads: panelReads(),
            revoked: services.revokedOf(request),
          });
          return { token, path: `${panelPrefix}${token}/`, lifeMs: panelLifeMs };
        },
      ),
      post("/api/panels/renew", PanelTokenBody, ({ body }): void => {
        if (!tokens.renew(body.token)) throw new HttpError(404, panelErrors[1]);
      }),
      post("/api/panels/close", PanelTokenBody, ({ body }): void => {
        tokens.close(body.token);
      }),
    ];
  },
  tokenPages: (services) => {
    const tokens = tokensOf(services);
    return {
      prefix: panelPrefix,
      handle: (request) => servePanel({ tokens, agent: (id) => agentsOf(services).get(id) }, request),
    };
  },
};
