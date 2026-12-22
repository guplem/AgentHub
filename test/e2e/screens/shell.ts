import type { Page } from "@playwright/test";
import type { Screen } from "../screen.ts";

// The connection line shows once the event socket opened.
const connected = async (page: Page): Promise<void> => {
  await page.locator('.shell__connection[data-connected="true"]').waitFor({ state: "attached" });
};

export const screens: readonly Screen[] = [
  { name: "home", path: "/", prepare: connected },
  { name: "settings", path: "/settings", fullPage: true, prepare: connected },
  { name: "not-found", path: "/nowhere", prepare: connected },
];
