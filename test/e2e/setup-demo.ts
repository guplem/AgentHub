// Starts the first-run setup of the demo again, for the specs and the captures.
import type { Page } from "@playwright/test";
import { ready, setEngine } from "./engines-demo.ts";

const at = (page: Page, path: string): string => new URL(path, page.url()).toString();

export async function changeSetup(page: Page, change: object): Promise<void> {
  const answer = await page.request.post(at(page, "/api/setup"), { data: change });
  if (!answer.ok()) throw new Error(`/api/setup answered ${String(answer.status())}`);
}

// As after an install: no progress, and no AI on the computer. `welcome` keeps the first words.
export async function startSetup(page: Page, welcome = false): Promise<void> {
  await page.request.post(at(page, "/api/setup/fake-reset"), { data: { finished: false } });
  await page.request.put(at(page, "/api/engines/default"), { data: { engine: null } });
  for (const engine of ["claude-code", "codex", "antigravity", "pi"])
    await setEngine(page, engine, { installed: false, loggedIn: false });
  await page.request.post(at(page, "/api/remote/fake"), { data: { stage: "missing" } });
  await page.request.post(at(page, "/api/backups/demo"), { data: { scene: "empty" } });
  if (!welcome) await changeSetup(page, { do: "begin" });
}

// The places of the demo, and where its agents live, before any spec changed them.
async function undoPlaces(page: Page): Promise<void> {
  const { places } = (await (await page.request.get(at(page, "/api/backups"))).json()) as {
    places: { id: string; kind: string; path: string }[];
  };
  for (const place of places.filter((each) => each.kind === "folder" && !each.path.endsWith("Backup disk")))
    await page.request.delete(at(page, `/api/backups/places/${place.id}`));
  const { path } = (await (await page.request.get(at(page, "/api/folders"))).json()) as { path: string };
  const agents = (await (await page.request.get(at(page, "/api/agents"))).json()) as {
    agent: { id: string; folder: string };
  }[];
  for (const { agent } of agents.filter((each) => each.agent.folder.includes("Trip planner")))
    await page.request.delete(at(page, `/api/agents/${agent.id}`));
  await page.request.post(at(page, "/api/backups/home"), { data: { path: `${path}/Documents/Agents` } });
}

// The demo as every other spec expects it.
export async function endSetup(page: Page): Promise<void> {
  await page.request.post(at(page, "/api/setup/fake-reset"), { data: { finished: true } });
  await page.request.put(at(page, "/api/engines/default"), { data: { engine: null } });
  for (const engine of ["claude-code", "codex", "antigravity", "pi"]) await setEngine(page, engine, ready);
  await page.request.post(at(page, "/api/remote/fake"), { data: { stage: "missing" } });
  await page.request.post(at(page, "/api/backups/demo"), { data: { scene: "real" } });
  await undoPlaces(page);
}
