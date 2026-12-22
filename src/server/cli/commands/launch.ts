import { openLogFile, type LogFile } from "../../platform/log-file.ts";
import { agenthubHome, agenthubPaths } from "../../state/paths.ts";
import type { Command } from "../command.ts";
import { launch } from "../launch.ts";

export const command: Command = {
  name: "launch",
  summary: "Open Agent Hub from the Start menu or the apps: like open, with each problem in the browser.",
  run: async (context) => {
    let log: LogFile | null = null;
    try {
      log = openLogFile(agenthubPaths(agenthubHome(context.env)).logFile);
    } catch {
      // With no log, such as on a full disk, the person must still see a page.
    }
    try {
      return await launch(context, (text) => log?.line(text));
    } finally {
      log?.close();
    }
  },
};
