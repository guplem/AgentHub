import { openInBrowser } from "../../platform/browser.ts";
import { localUrl } from "../../platform/local-server.ts";
import { exitCodes } from "../../platform/exit-codes.ts";
import type { Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { startAgentHub } from "../lifecycle.ts";
import { reportStart, sayLifecycle } from "../say-start.ts";

export const command: Command = {
  name: "open",
  summary: "Open Agent Hub in the browser, and start it first when it is stopped.",
  run: async (context) => {
    const config = readConfigOrSay(context);
    if (config === null) return exitCodes.badConfig;
    context.out(sayLifecycle(context, "starting"));
    const result = await startAgentHub(context, config);
    if (result.kind !== "running") {
      return reportStart(context, config, result, { done: "started", failed: "notStarted" });
    }
    const url = localUrl(result.status.port);
    const opened = await openInBrowser(context.system.platform, context.env, url, context.system.spawn);
    context.out(sayLifecycle(context, opened ? "opened" : "openByHand", { url }));
    return exitCodes.clean;
  },
};
