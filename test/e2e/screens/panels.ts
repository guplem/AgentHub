import type { Page } from "@playwright/test";
import type { Screen } from "../screen.ts";

const open =
  (name: string, text: string) =>
  async (page: Page): Promise<void> => {
    await page.getByRole("button", { name: new RegExp(`^(New messages )?${name}`) }).click();
    await page.frameLocator(`iframe[title="Panel of ${name}"]`).getByText(text).waitFor();
    // The frame takes the height that the panel tells.
    await page.locator(".panel[style]").waitFor();
  };

export const screens: readonly Screen[] = [
  { name: "panel-gym", path: "/", prepare: open("Gym routines", "2 of 3 sessions done") },
  { name: "panel-class", path: "/", prepare: open("Class helper", "Ancient Rome") },
];
