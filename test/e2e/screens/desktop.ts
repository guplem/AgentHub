import { expect } from "@playwright/test";
import type { Screen } from "../screen.ts";

// The settings of Agent Hub as a program on this computer.
export const screens: readonly Screen[] = [
  {
    name: "computer",
    path: "/settings/computer",
    prepare: async (page) => {
      await expect(page.getByRole("switch", { name: "Keep this computer awake" })).toBeVisible();
    },
  },
];
