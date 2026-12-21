import { startApp } from "../../app.ts";
import { ConfigError, readConfig } from "../../config.ts";
import type { CliContext, Command } from "../command.ts";

function portInUse(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === "EADDRINUSE";
}

function startFailure(error: unknown, env: CliContext["env"]): string {
  if (error instanceof ConfigError) return error.message;
  if (portInUse(error)) {
    const port = String(readConfig(env).port);
    return [
      `Agent Hub may already be running. Open http://127.0.0.1:${port} in your browser.`,
      `If it is not there, another program uses port ${port}. Close that program,`,
      "or start Agent Hub with AGENTHUB_PORT set to another port.",
    ].join("\n");
  }
  return `Agent Hub could not start: ${error instanceof Error ? error.message : String(error)}`;
}

export const command: Command = {
  name: "run",
  summary: "Start Agent Hub and serve the web app until it is stopped.",
  run: async (context) => {
    let app;
    try {
      app = await startApp({
        env: context.env,
        build: context.build,
        ...(context.webPage === undefined ? {} : { webPage: context.webPage }),
        ...(context.webFiles === undefined ? {} : { webFiles: context.webFiles }),
      });
    } catch (error) {
      context.err(`${startFailure(error, context.env)}\n`);
      return 1;
    }
    context.out(`Agent Hub is running at ${app.url}\n`);
    await new Promise<void>((resolve) => {
      process.once("SIGINT", resolve);
      process.once("SIGTERM", resolve);
    });
    await app.stop();
    return 0;
  },
};
