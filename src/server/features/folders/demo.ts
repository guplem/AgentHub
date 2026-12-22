// A small invented computer inside the demo's temporary home, so the folder picker of the demo and
// its captures never show a real disk.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

export async function demoComputer(home: string): Promise<string> {
  const computer = join(home, "Computer");
  for (const folder of [
    ["Documents", "Agents"],
    ["Documents", "School"],
    ["Documents", "Taxes 2026"],
    ["Desktop"],
    ["Downloads"],
    ["Pictures", "Holidays"],
    ["OneDrive"],
  ]) {
    await mkdir(join(computer, ...folder), { recursive: true });
  }
  return computer;
}
