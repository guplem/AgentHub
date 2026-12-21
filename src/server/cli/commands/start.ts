import { exitCodes } from "../../platform/exit-codes.ts";
import type { Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { startAgentHub } from "../lifecycle.ts";
import { reportStart, sayLifecycle } from "../say-start.ts";

export const command: Command = {
  name: "start",
  summary: "Start Agent Hub in the background, with no window.",
  run: async (context) => {
    const config = readConfigOrSay(context);
    if (config === null) return exitCodes.badConfig;
    context.out(sayLifecycle(context, "starting"));
    return reportStart(context, config, await startAgentHub(context, config), {
      done: "started",
      failed: "notStarted",
    });
  },
};
