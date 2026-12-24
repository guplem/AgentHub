import type { Locator, Page } from "@playwright/test";
import { messages as createMessages } from "../../../src/web/features/agents/create/messages.ts";
import { messages as filesMessages } from "../../../src/web/features/agents/files/messages.ts";
import { messages as agentMessages } from "../../../src/web/features/agents/messages.ts";
import { messages as folderMessages } from "../../../src/web/app/folders/messages.ts";
import type { Screen } from "../screen.ts";
import { wordsOf, type Words } from "../words.ts";

const tile = (page: Page, name: string): Locator => page.locator(".ui-agent-tile", { hasText: name });
const row = (page: Page, name: string): Locator => page.getByRole("link", { name: new RegExp(`^${name}`) });

type FileWords = Words<keyof (typeof filesMessages)["en"]>;

// The agent id is random, so each screen starts on "My agents" and clicks to its target.
const classHelper = async (page: Page): Promise<FileWords> => {
  const t = await wordsOf(page, filesMessages);
  await tile(page, "Class helper").click();
  await page.getByRole("tab", { name: t("tab") }).click();
  await row(page, t("memory")).waitFor();
  return t;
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
  {
    name: "agent-files",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await classHelper(page);
    },
  },
  {
    // The chat that "New procedure" opens, with a sentence to finish.
    name: "agent-new-procedure",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await classHelper(page);
      await page.locator(".agent-files__section .actions button").click();
      await page.locator(".chats-composer textarea").waitFor();
    },
    after: async (page: Page): Promise<void> => {
      await page.locator(".chats-composer textarea").fill("");
    },
  },
  {
    name: "agent-file-markdown",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      const t = await classHelper(page);
      await row(page, t("memory")).click();
      await row(page, "Class").click();
      await page.getByRole("heading", { name: "Class 4B" }).waitFor();
    },
  },
  {
    name: "agent-file-folder",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      const t = await classHelper(page);
      await row(page, t("exports")).click();
      await row(page, "Term 2 marks.xlsx").waitFor();
    },
  },
  {
    name: "agent-settings",
    path: "/",
    fullPage: true,
    prepare: async (page: Page): Promise<void> => {
      const t = await wordsOf(page, agentMessages);
      await classHelper(page);
      await page.getByRole("link", { name: t("settingsLink") }).click();
      await page.getByRole("switch", { name: t("trust") }).waitFor();
    },
  },
  {
    name: "create-agent",
    path: "/agents/new",
    prepare: async (page: Page): Promise<void> => {
      await page.locator(".agents-create__idea-list").waitFor();
      await page.locator(".agents-suggestion").waitFor();
    },
  },
  {
    name: "create-agent-look",
    path: "/agents/new",
    prepare: async (page: Page): Promise<void> => {
      const t = await wordsOf(page, createMessages);
      await page.locator(".agents-create__idea").first().click();
      await page.getByText(t("lookStep")).click();
      await page.getByRole("radiogroup", { name: t("color") }).waitFor();
    },
  },
  {
    name: "create-agent-place",
    path: "/agents/new",
    prepare: async (page: Page): Promise<void> => {
      const t = await wordsOf(page, createMessages);
      await page.locator(".agents-create__idea").first().click();
      await page.getByRole("button", { name: t("next") }).click();
      await page.locator(".agents-create__path .folder-way").waitFor();
    },
  },
  {
    name: "add-folder",
    path: "/agents/add",
    prepare: async (page: Page): Promise<void> => {
      const t = await wordsOf(page, folderMessages);
      await page.getByRole("button", { name: t("open", { name: t("documents") }) }).click();
      await page.getByRole("button", { name: t("open", { name: "School" }) }).waitFor();
    },
  },
];
