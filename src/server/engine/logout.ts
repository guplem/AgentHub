import type { RunCommand } from "../platform/command.ts";

// Runs a program's own sign-out. A refusal, or no end in 30 seconds, is an error, so the page never
// takes it for a login that comes from elsewhere.
export async function runLogout(
  run: RunCommand,
  command: readonly string[],
  environment: Readonly<Record<string, string>>,
): Promise<void> {
  const { exitCode, stdout, stderr } = await run(command, { timeoutMs: 30_000, env: environment });
  if (exitCode === 0) return;
  const said = `${stdout}\n${stderr}`.trim().split("\n").at(-1) ?? "";
  throw new Error(said === "" ? "The program did not sign out." : said);
}
