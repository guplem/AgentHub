import type { Command } from "../command.ts";

export const command: Command = {
  name: "version",
  summary: "Print the version of Agent Hub.",
  run: (context) => {
    context.out(`${context.build.version}\n`);
    return Promise.resolve(0);
  },
};
