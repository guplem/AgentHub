import { expect, type Page } from "@playwright/test";
import type { Screen } from "../screen.ts";

const switchShown = async (page: Page): Promise<void> => {
  await expect(page.getByRole("switch", { name: "Keep this computer awake" })).toBeVisible();
};

// The settings of Agent Hub as a program on this computer.
export const screens: readonly Screen[] = [
  { name: "computer", path: "/settings/computer", prepare: switchShown },
];
