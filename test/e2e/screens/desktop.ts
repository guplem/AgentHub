import { expect, type Page } from "@playwright/test";
import { messages } from "../../../src/web/features/desktop/messages.ts";
import type { Screen } from "../screen.ts";
import { wordsOf } from "../words.ts";

const switchShown = async (page: Page): Promise<void> => {
  const t = await wordsOf(page, messages);
  await expect(page.getByRole("switch", { name: t("keepAwake") })).toBeVisible();
};

// The settings of Agent Hub as a program on this computer.
export const screens: readonly Screen[] = [
  { name: "computer", path: "/settings/computer", prepare: switchShown },
];
