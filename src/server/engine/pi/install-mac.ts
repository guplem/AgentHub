// Installs Pi on a Mac with its own installer. It needs Node.js, which few Macs have, and offers it only
// in a terminal. So it runs in one, and gets the answers of a person who wants Pi and nothing more.
import { SetupError } from "../../../shared/engine-setup.ts";
import type { TerminalStarter } from "../../platform/terminal.ts";

// What to type after this output, or null while it asks nothing. The PATH of the person's own Terminal
// stays as it is, and Agent Hub starts Pi itself.
export function answerPi(output: string): string | null {
  if (/\[Y\/n\]\s*$/.test(output)) return /Install them now with[^\n]*$/.test(output) ? "y\r" : "n\r";
  // This question takes one key, and has no Enter.
  return /Choose an action:[\s\S]*Do nothing/.test(output) ? "y" : null;
}

const installMs = 10 * 60_000;

export async function installPiOnMac(inputs: {
  readonly homeFolder: string;
  readonly environment: Readonly<Record<string, string>>;
  readonly start: TerminalStarter;
}): Promise<void> {
  // Downloaded whole before it runs: a broken download then fails, and never runs by halves.
  const script = 'script=$(curl -fsSL https://pi.dev/install.sh) || exit; sh -c "$script"';
  const terminal = inputs.start(["sh", "-c", script], {
    cwd: inputs.homeFolder,
    environment: { ...inputs.environment, TERM: "dumb" },
    timeoutMs: installMs,
  });
  // The output before this was answered.
  let answered = 0;
  terminal.onOutput(() => {
    const all = terminal.output();
    const answer = answerPi(all.slice(answered));
    if (answer === null) return;
    answered = all.length;
    terminal.write(answer);
  });
  if ((await terminal.exited) === 0) return;
  const words = terminal.output().trim().split("\n").at(-1)?.trim().slice(0, 300) ?? "";
  const network = /could not resolve|timed out|connection|network|unable to connect|ssl|curl: \(/i;
  throw new SetupError(network.test(terminal.output()) ? "network" : "failed", words);
}
