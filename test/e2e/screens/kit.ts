import type { Page } from "@playwright/test";
import type { Screen } from "../screen.ts";

export const screens: readonly Screen[] = [
  { name: "kit", path: "/kit", fullPage: true },
  {
    name: "kit-dialog",
    path: "/kit",
    prepare: async (page: Page): Promise<void> => {
      await page.getByRole("button", { name: /dialog|ventana|finestra/i }).click();
      await page.getByRole("dialog").waitFor();
    },
  },
];
