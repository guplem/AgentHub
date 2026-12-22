// Temporary: runs the installer of Pi in a pseudo-terminal, with the short PATH of a LaunchAgent.
import { startTerminal } from "../../src/server/platform/terminal.ts";
const terminal = startTerminal(
  ["sh", "-c", 'script=$(curl -fsSL https://pi.dev/install.sh) || exit; sh -c "$script"'],
  {
    cwd: process.env["HOME"]!,
    environment: { HOME: process.env["HOME"]!, PATH: "/usr/bin:/bin:/usr/sbin:/sbin", TERM: "dumb" },
    timeoutMs: 150_000,
  },
);
let asked = 0;
terminal.onOutput(() => {
  const count = terminal.output().split("[Y/n]").length - 1;
  while (asked < count) {
    asked += 1;
    const question = terminal.output().split("[Y/n]")[asked - 1] ?? "";
    terminal.write(/Start pi now\?\s*$/.test(question) ? "n\r" : "y\r");
  }
});
console.log("exit", await terminal.exited);
console.log(terminal.output().slice(-3_000));
