import type { Page } from "@playwright/test";
import { fillPanel, makeAssistant, removeAssistants } from "../assistant-demo.ts";
import type { Screen } from "../screen.ts";

const panel =
  (filled: boolean) =>
  async (page: Page): Promise<void> => {
    const id = await makeAssistant(page);
    if (filled) await fillPanel(page);
    await page.goto(new URL(`/agents/${id}/panel`, page.url()).toString());
    await page
      .frameLocator("iframe")
      .locator(filled ? ".row" : "#hello")
      .first()
      .waitFor();
    await page.locator(".panel[style]").waitFor();
  };

export const screens: readonly Screen[] = [
  {
    name: "assistant-create",
    path: "/agents/new",
    prepare: async (page: Page): Promise<void> => {
      await page.locator(".agents-suggestion").click();
      await page.locator(".agents-create__name").waitFor();
    },
  },
  {
    name: "assistant-first-chat",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await panel(false)(page);
      // The same message as after the creation.
      await page.frameLocator("iframe").locator("#hello button").click();
      await page.locator(".chats-send--ready").waitFor();
    },
    after: removeAssistants,
  },
  { name: "assistant-panel-new", path: "/", prepare: panel(false), after: removeAssistants },
  { name: "assistant-panel", path: "/", prepare: panel(true), after: removeAssistants },
];
