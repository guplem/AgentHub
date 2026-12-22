import type { Page } from "@playwright/test";
import { messages } from "../../../src/web/features/panels/messages.ts";
import type { Screen } from "../screen.ts";
import { wordsOf } from "../words.ts";

const open =
  (name: string, text: string) =>
  async (page: Page): Promise<void> => {
    const t = await wordsOf(page, messages);
    await page.locator(".ui-agent-tile", { hasText: name }).click();
    await page
      .frameLocator(`iframe[title="${t("title", { name })}"]`)
      .getByText(text)
      .waitFor();
    // The frame takes the height that the panel tells.
    await page.locator(".panel[style]").waitFor();
  };

export const screens: readonly Screen[] = [
  { name: "panel-gym", path: "/", prepare: open("Gym routines", "2 of 3 sessions done") },
  { name: "panel-class", path: "/", prepare: open("Class helper", "Ancient Rome") },
];
