// Temporary: shows the menu bar icon in each look and takes a picture of it.
import { systemLineProcessStarter } from "../../src/server/platform/line-process.ts";
import { readFileSync } from "node:fs";
const script = readFileSync("src/server/platform/tray/menu-bar.jxa", "utf8");
const start = (trace: string) =>
  systemLineProcessStarter(["osascript", "-l", "JavaScript", "-e", script], {
    cwd: process.cwd(),
    environment: { ...process.env, AGENTHUB_TRAY_TRACE: trace } as Record<string, string>,
    lineFile: "/tmp/view",
  });
const labels = {
  open: "Open Agent Hub",
  restart: "Restart",
  usePort: "Use another address",
  quit: "Quit Agent Hub",
};
const view = (background: string, badge: string | null, alert: boolean, tooltip: string) =>
  JSON.stringify({ background, badge, alert, tooltip, canOpen: true, portAction: false, labels });
const began = Date.now();
const child = start("1");
const lines: string[] = [];
void (async () => {
  for await (const line of child.lines) lines.push(`${String(Date.now() - began)} ms ${line}`);
})();
const shot = async (name: string) => {
  await Bun.spawn(["screencapture", "-x", `shots/${name}.png`]).exited;
};
child.publish(view("#0F766E", null, false, "Agent Hub: Ready"));
for (let i = 0; i < 100 && !child.stderrTail().includes("view shown"); i += 1) await Bun.sleep(200);
console.log("first view after", Date.now() - began, "ms");
await Bun.sleep(1_000);
await shot("tray-ready");
child.publish(view("#0F766E", "#2563EB", false, "Agent Hub: An agent is working"));
await Bun.sleep(1_500);
await shot("tray-working");
child.publish(view("#DC2626", null, true, "Agent Hub: Port 7460 is in use"));
await Bun.sleep(1_500);
await shot("tray-problem");
const pid = Bun.spawnSync(["pgrep", "-n", "osascript"]).stdout.toString().trim();
const memory = () => Bun.spawnSync(["ps", "-o", "rss=,%cpu=,time=", "-p", pid]).stdout.toString().trim();
console.log("memory", memory());
await Bun.sleep(20_000);
console.log("memory later", memory());
await child.close(5_000);
console.log("closed", await child.exited, lines, child.stderrTail());
const picks = start("pick");
const picked: string[] = [];
void (async () => {
  for await (const line of picks.lines) picked.push(line);
})();
picks.publish(view("#0F766E", null, false, "x"));
await Bun.sleep(5_000);
console.log("picked", picked, picks.stderrTail());
await picks.close(5_000);
process.exit(0);
