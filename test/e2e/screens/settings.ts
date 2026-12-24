import type { Page } from "@playwright/test";
import type { Screen } from "../screen.ts";

const demo = (page: Page, scene: string): Promise<unknown> =>
  page.request.post(new URL("/api/backups/demo", page.url()).toString(), { data: { scene } });

const listed = (page: Page): Promise<void> => page.locator('[data-area="backups"] .ui-row__note').waitFor();

export const screens: readonly Screen[] = [
  { name: "settings", path: "/settings", prepare: listed },
  {
    name: "settings-update",
    path: "/settings",
    prepare: async (page: Page): Promise<void> => {
      await listed(page);
      await page.route("**/api/updates/*", async (route) => {
        const status = await page.request.get(new URL("/api/updates/status", page.url()).toString());
        const found = { latest: "9.9.9", available: true, lastCheckAt: new Date().toISOString() };
        await route.fulfill({ json: { ...((await status.json()) as object), ...found } });
      });
      await page.locator(".desktop-version > .ui-button").click();
      await page.locator(".desktop-version .ui-button--primary:enabled").waitFor();
    },
  },
  {
    name: "settings-setup-again",
    path: "/settings",
    prepare: async (page: Page): Promise<void> => {
      await page.locator('[data-area="setup"]').click();
      await page.locator(".ui-dialog[open]").waitFor();
    },
  },
  { name: "settings-look", path: "/settings/look" },
  {
    // A full backup disk, and updates that fail since long ago.
    name: "settings-attention",
    path: "/settings",
    fullPage: true,
    prepare: async (page: Page): Promise<void> => {
      await demo(page, "full");
      await page.route("**/api/updates/status", async (route) => {
        const answer = (await (await route.fetch()).json()) as Record<string, unknown>;
        await route.fulfill({
          json: { ...answer, failingSince: new Date(Date.now() - 8 * 86_400_000).toISOString() },
        });
      });
      await page.reload();
      await page.locator(".settings-problem").nth(1).waitFor();
    },
    after: async (page: Page): Promise<void> => {
      await demo(page, "real");
    },
  },
];
