import { startApp } from "../../app.ts";
import { ConfigError } from "../../config.ts";
import type { Command } from "../command.ts";

function portInUse(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === "EADDRINUSE";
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
      });
    } catch (error) {
      if (error instanceof ConfigError) context.err(`${error.message}\n`);
      else if (portInUse(error)) {
        context.err(
          "Another program uses the port of Agent Hub. Close it, or set AGENTHUB_PORT to another port.\n",
        );
      } else throw error;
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
