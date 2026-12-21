import { exitCodes } from "../../platform/exit-codes.ts";
import type { Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { stopAgentHub } from "../lifecycle.ts";
import { sayLifecycle } from "../say-start.ts";

export const command: Command = {
  name: "stop",
  summary: "Stop Agent Hub. It starts again at the next login.",
  run: async (context) => {
    const config = readConfigOrSay(context);
    if (config === null) return exitCodes.badConfig;
    context.out(sayLifecycle(context, "stopping"));
    const result = await stopAgentHub(context, config);
    if (result === "failed") {
      context.err(sayLifecycle(context, "notStopped"));
      return exitCodes.crash;
    }
    context.out(sayLifecycle(context, result === "stopped" ? "stopped" : "notRunning"));
    return exitCodes.clean;
  },
};
