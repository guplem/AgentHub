import { expect, type Page } from "@playwright/test";
import type { Screen } from "../screen.ts";

async function scene(page: Page, name: string): Promise<void> {
  const url = `${new URL(page.url()).origin}/api/backups/demo`;
  const answer = await page.request.post(url, { data: { scene: name } });
  expect(answer.ok()).toBe(true);
}

const real = (page: Page): Promise<void> => scene(page, "real");

// Shows a scripted state of the backups.
const shows =
  (name: string, state: string) =>
  async (page: Page): Promise<void> => {
    await scene(page, name);
    await page.reload();
    await expect(page.locator(`.backups-state[data-state="${state}"]`)).toBeVisible();
  };

// Goes through the restore up to the list of agents.
async function restoreList(page: Page): Promise<void> {
  await page.locator(".backups-option", { hasText: "Backup disk" }).click();
  await expect(page.locator(".backups-option .ui-avatar").first()).toBeVisible();
}

async function restoreDays(page: Page): Promise<void> {
  await restoreList(page);
  await page.locator(".backups-option").first().click();
  await expect(page.locator(".backups-option").nth(3)).toBeVisible();
}

// Answers the login of the GitHub in memory, as the person would on GitHub's page.
async function github(page: Page, login: "waiting" | "approved"): Promise<void> {
  const url = `${new URL(page.url()).origin}/api/backups/github/fake`;
  expect((await page.request.post(url, { data: { login } })).ok()).toBe(true);
}

async function githubCode(page: Page): Promise<void> {
  await github(page, "waiting");
  await page.locator(".ui-disclosure__line").first().click();
  await page.locator(".backups-github-start").click();
  await expect(page.locator(".backups-code")).toBeVisible();
}

async function githubConnected(page: Page): Promise<void> {
  await githubCode(page);
  await github(page, "approved");
  await expect(page.locator(".backups-place__link")).toBeVisible();
  await expect(page.locator('.backups-state[data-state="safe"]')).toBeVisible();
}

// Leaves the demo with no GitHub and no login.
async function noGitHub(page: Page): Promise<void> {
  const origin = new URL(page.url()).origin;
  await page.request.delete(`${origin}/api/backups/github/connect`);
  const view = (await (await page.request.get(`${origin}/api/backups`)).json()) as {
    places: { id: string; kind: string }[];
  };
  for (const place of view.places.filter((each) => each.kind === "github"))
    await page.request.delete(`${origin}/api/backups/places/${place.id}`);
  await github(page, "waiting");
}

const path = "/settings/backups";

// An agent that lives in the demo's Google Drive joins the list, and leaves it again.
const demoFolders = async (page: Page): Promise<string> => {
  const origin = new URL(page.url()).origin;
  return ((await (await page.request.get(`${origin}/api/folders`)).json()) as { path: string }).path;
};
async function online(page: Page): Promise<void> {
  const origin = new URL(page.url()).origin;
  const folder = `${await demoFolders(page)}/Google Drive/Agents/Trip planner`;
  expect((await page.request.post(`${origin}/api/agents/add`, { data: { folder } })).ok()).toBe(true);
  await expect(page.locator(".backups-place")).toHaveCount(2);
  await expect(page.locator('.backups-state[data-state="safe"]')).toBeVisible();
}
async function offline(page: Page): Promise<void> {
  const origin = new URL(page.url()).origin;
  const list = (await (await page.request.get(`${origin}/api/agents`)).json()) as {
    agent: { id: string; name: string };
  }[];
  for (const { agent } of list.filter((each) => each.agent.name === "Trip planner"))
    await page.request.delete(`${origin}/api/agents/${agent.id}`);
}

export const screens: readonly Screen[] = [
  { name: "backups-safe", path, fullPage: true, prepare: shows("real", "safe") },
  { name: "backups-none", path, fullPage: true, prepare: shows("empty", "no-place"), after: real },
  { name: "backups-online", path, fullPage: true, prepare: online, after: offline },
  {
    name: "backups-home",
    path: `${path}/home`,
    fullPage: true,
    prepare: (page: Page) => expect(page.locator(".backups-option")).toHaveCount(3),
  },
  { name: "backups-copying", path, prepare: shows("copying", "copying"), after: real },
  { name: "backups-offline", path, prepare: shows("offline", "offline"), after: real },
  { name: "backups-full", path, prepare: shows("full", "problem"), after: real },
  { name: "backups-github-code", path, fullPage: true, prepare: githubCode, after: noGitHub },
  { name: "backups-github", path, fullPage: true, prepare: githubConnected, after: noGitHub },
  { name: "restore-agents", path: `${path}/restore`, fullPage: true, prepare: restoreList },
  { name: "restore-days", path: `${path}/restore`, fullPage: true, prepare: restoreDays },
  {
    name: "restore-where-to",
    path: `${path}/restore`,
    fullPage: true,
    prepare: async (page: Page): Promise<void> => {
      await restoreDays(page);
      await page.locator(".backups-option").nth(1).click();
      await expect(page.locator(".backups-option").nth(1)).toBeVisible();
    },
  },
];
