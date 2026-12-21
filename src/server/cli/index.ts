import type { CliContext, Command } from "./command.ts";
import * as registry from "./commands/index.ts";

const commands: readonly Command[] = Object.values(registry);

function usage(): string {
  const width = Math.max(...commands.map((command) => command.name.length));
  const lines = commands.map((command) => `  ${command.name.padEnd(width)}  ${command.summary}`);
  return `Usage: agenthub <command>\n\nCommands:\n${lines.join("\n")}\n`;
}

export async function runCli(context: CliContext): Promise<number> {
  const [name, ...rest] = context.argv;
  if (name === undefined || name === "help" || name === "--help" || name === "-h") {
    context.out(usage());
    return 0;
  }
  const command = commands.find((candidate) => candidate.name === name);
  if (command === undefined) {
    context.err(`Unknown command "${name}".\n\n${usage()}`);
    return 2;
  }
  return command.run({ ...context, argv: rest });
}
