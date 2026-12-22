import type { Locator, Page } from "@playwright/test";
import type { Screen } from "../screen.ts";

const tile = (page: Page, name: string): Locator =>
  // An agent with news says "New messages" first.
  page.getByRole("button", { name: new RegExp(`^(New messages )?${name}`) });
const row = (page: Page, name: string): Locator => page.getByRole("link", { name: new RegExp(`^${name}`) });

// The agent id is random, so each screen starts on "My agents" and clicks to its target.
const classHelper = async (page: Page): Promise<void> => {
  await tile(page, "Class helper").click();
  await page.getByRole("tab", { name: "Files" }).click();
  await row(page, "Memory").waitFor();
};

export const screens: readonly Screen[] = [
  {
    name: "my-agents",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await tile(page, "Class helper").waitFor();
      await tile(page, "Invoices").waitFor();
    },
  },
  { name: "agent-files", path: "/", prepare: classHelper },
  {
    name: "agent-file-markdown",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await classHelper(page);
      await row(page, "Memory").click();
      await row(page, "class.md").click();
      await page.getByRole("heading", { name: "Class 4B" }).waitFor();
    },
  },
  {
    name: "agent-file-folder",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await classHelper(page);
      await row(page, "Made for you").click();
      await row(page, "Term 2 marks.xlsx").waitFor();
    },
  },
  {
    name: "agent-settings",
    path: "/",
    fullPage: true,
    prepare: async (page: Page): Promise<void> => {
      await classHelper(page);
      await page.getByRole("link", { name: "Agent settings" }).click();
      await page.getByRole("switch", { name: "Full trust" }).waitFor();
    },
  },
  {
    name: "create-agent",
    path: "/agents/new",
    prepare: async (page: Page): Promise<void> => {
      await page.getByRole("heading", { name: "Ideas" }).waitFor();
    },
  },
  {
    name: "create-agent-look",
    path: "/agents/new",
    prepare: async (page: Page): Promise<void> => {
      await page.getByLabel("Name").fill("Class helper");
      await page.getByRole("button", { name: "Next" }).click();
      await page.getByRole("radiogroup", { name: "Colour" }).waitFor();
    },
  },
  {
    name: "add-folder",
    path: "/agents/add",
    prepare: async (page: Page): Promise<void> => {
      await page.getByRole("button", { name: "Open Documents" }).click();
      await page.getByRole("button", { name: "Open School" }).waitFor();
    },
  },
];
