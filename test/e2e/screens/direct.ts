import type { Page } from "@playwright/test";
import { messages } from "../../../src/web/features/chats/messages.ts";
import type { Screen } from "../screen.ts";
import { wordsOf } from "../words.ts";

export const screens: readonly Screen[] = [
  {
    name: "direct-list",
    path: "/chat",
    prepare: (page: Page): Promise<void> => page.locator(".chats-list__new:visible").waitFor(),
  },
  {
    name: "direct-new",
    path: "/chat/new",
    prepare: (page: Page): Promise<void> => page.locator(".chats-hello").waitFor(),
  },
  {
    name: "direct-chat",
    path: "/chat/new",
    prepare: async (page: Page): Promise<void> => {
      const t = await wordsOf(page, messages);
      await page.getByRole("textbox", { name: t("directPlaceholder") }).fill("Why is the sky blue?");
      await page.getByRole("button", { name: t("send") }).click();
      await page.getByText("Done. I made a short exercise").waitFor();
    },
    after: async (page: Page): Promise<void> => {
      const t = await wordsOf(page, messages);
      await page.getByRole("button", { name: t("delete") }).click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: t("delete") })
        .click();
      await page.getByRole("dialog").waitFor({ state: "hidden" });
    },
  },
  {
    name: "direct-settings",
    path: "/chat/settings",
    prepare: (page: Page): Promise<void> => page.locator(".agents-permissions").waitFor(),
  },
];
