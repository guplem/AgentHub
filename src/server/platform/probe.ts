// Only for a probe of issue 195. It never goes to main.
import { appendFileSync } from "node:fs";
import { join } from "node:path";

export function probe(text: string): void {
  try {
    const at = new Date().toISOString().slice(11);
    const who = `${String(process.pid)}/${process.argv.at(-1)?.slice(-12) ?? ""}`;
    appendFileSync(join(process.env["APPDATA"] ?? "/tmp", "probe.log"), `${at} ${who} ${text}\n`);
  } catch {
    // The next line may come.
  }
}
let last = performance.now();
setInterval(() => {
  const now = performance.now();
  if (now - last > 700) probe(`LAG ${String(Math.round(now - last))}`);
  last = now;
}, 200).unref();
