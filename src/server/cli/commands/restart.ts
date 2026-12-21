import type { Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { restartAgentHub } from "../lifecycle.ts";
import { reportStart } from "../say-start.ts";

export const command: Command = {
  name: "restart",
  summary: "Stop Agent Hub and start it again.",
  run: async (context) => {
    const config = readConfigOrSay(context);
    if (config === null) return 2;
    const result = await restartAgentHub(context, config);
    // A restart always reports the new start, never "already running".
    return reportStart(
      context,
      config,
      result.kind === "running" ? { ...result, already: false } : result,
      "restarted",
    );
  },
};
