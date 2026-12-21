import type { Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { stopAgentHub } from "../lifecycle.ts";
import { sayLifecycle } from "../say-start.ts";

export const command: Command = {
  name: "stop",
  summary: "Stop Agent Hub. It starts again at the next login.",
  run: async (context) => {
    const config = readConfigOrSay(context);
    if (config === null) return 2;
    const result = await stopAgentHub(context, config);
    if (result === "failed") {
      context.err(sayLifecycle(context, "notStopped"));
      return 1;
    }
    context.out(sayLifecycle(context, result === "stopped" ? "stopped" : "notRunning"));
    return 0;
  },
};
