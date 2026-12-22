import { openLogFile } from "../../platform/log-file.ts";
import { agenthubHome, agenthubPaths } from "../../state/paths.ts";
import type { Command } from "../command.ts";
import { launch } from "../launch.ts";

export const command: Command = {
  name: "launch",
  summary: "Open Agent Hub from the Start menu or the apps: like open, with each problem in the browser.",
  run: async (context) => {
    const log = openLogFile(agenthubPaths(agenthubHome(context.env)).logFile);
    try {
      return await launch(context, log.line);
    } finally {
      log.close();
    }
  },
};
