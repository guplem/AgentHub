// A personal assistant in the demo, made from its template, for the specs and the captures.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { Agent, AgentDefaults, AgentList } from "../../src/shared/agents.ts";

const at = (page: Page, path: string): string => new URL(path, page.url()).toString();
const name = "Nora";

// Gives the agent's id. The folder stays on the disk when the agent goes, so a second call adds it again.
export async function makeAssistant(page: Page): Promise<string> {
  const { parent } = AgentDefaults.parse(
    await (await page.request.get(at(page, "/api/agents/defaults"))).json(),
  );
  const language = await page.evaluate(() => navigator.language.slice(0, 2));
  const made = await page.request.post(at(page, "/api/agents/create"), {
    data: { name, purpose: "", color: "teal", parent, language, template: "personal-assistant" },
  });
  if (made.ok()) return Agent.parse(await made.json()).id;
  const added = await page.request.post(at(page, "/api/agents/add"), {
    data: { folder: `${parent}/${name}`, name, color: "teal" },
  });
  return Agent.parse(await added.json()).id;
}

// Fills its panel, as the agent does after a talk. The demo runs on this computer.
export async function fillPanel(page: Page, change: object = {}, broken?: string): Promise<void> {
  const { parent } = AgentDefaults.parse(
    await (await page.request.get(at(page, "/api/agents/defaults"))).json(),
  );
  const inDays = (days: number): string => {
    const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map((part) => String(part).padStart(2, "0"))
      .join("-");
  };
  const data = {
    met: true,
    focus: "Send the school form before Friday",
    upcoming: [
      { date: inDays(-2), text: "This day has passed" },
      { date: inDays(3), text: "Ana's birthday: a present from the list" },
      { date: `${inDays(0)} 17:30`, text: "Dentist at 17:30" },
      { date: inDays(20), text: "Car insurance ends" },
    ],
    tasks: ["Fill in the school form", "Book the train to Girona"],
    waiting: ["The plumber: a price for the bathroom, asked on Monday"],
    ...change,
  };
  await writeFile(join(parent, name, "memory", "panel.json"), broken ?? JSON.stringify(data, null, 2));
}

// Takes every assistant off the list, so the demo suggests one again.
export async function removeAssistants(page: Page): Promise<void> {
  const list = AgentList.parse(await (await page.request.get(at(page, "/api/agents"))).json());
  for (const { agent } of list)
    if (agent.name.startsWith(name)) await page.request.delete(at(page, `/api/agents/${agent.id}`));
}
