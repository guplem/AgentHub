import type { Page } from "@playwright/test";
import type { Screen } from "../screen.ts";
import { addProfiles, demoPassword, endProfiles, setPassword } from "../profiles-demo.ts";

// A page that is not connected yet never hears of the new people.
const people = async (page: Page): Promise<void> => {
  await page.locator('.shell__connection[data-connected="true"]').waitFor({ state: "attached" });
  await addProfiles(page, ["Marc", "Àvia Rosa"]);
};

const field = (page: Page): Promise<void> => page.locator(".page form input").waitFor();

async function answer(page: Page, text: string): Promise<void> {
  await page.locator(".page form input").fill(text);
  await page.keyboard.press("Enter");
}

export const screens: readonly Screen[] = [
  {
    name: "profiles",
    path: "/settings/profiles",
    prepare: (page: Page): Promise<void> => page.locator(".page .ui-button--primary").waitFor(),
  },
  { name: "profiles-new", path: "/settings/profiles/new", prepare: field },
  {
    name: "profiles-new-password",
    path: "/settings/profiles/new",
    prepare: async (page: Page): Promise<void> => {
      await field(page);
      await answer(page, "Marc");
      await page.waitForFunction(
        () => document.querySelector<HTMLInputElement>(".page form input")?.value === "",
      );
      // An earlier screen may have named the first person already.
      if ((await page.locator('.page form input[type="password"]').count()) === 0)
        await answer(page, "Laura");
      await page.locator('.page form input[type="password"]').waitFor();
    },
  },
  {
    name: "profiles-several",
    path: "/settings/profiles",
    fullPage: true,
    prepare: async (page: Page): Promise<void> => {
      await people(page);
      await setPassword(page, demoPassword);
      await page.locator(".profile-others li").nth(1).waitFor();
      await page.locator(".profile-own").waitFor();
    },
    after: endProfiles,
  },
  {
    name: "profiles-who",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await people(page);
      await page.goto(new URL("/who", page.url()).toString());
      await page.locator(".profile-people li").nth(2).waitFor();
    },
    after: endProfiles,
  },
  {
    name: "profiles-password",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await people(page);
      await setPassword(page, demoPassword);
      await page.goto(new URL("/enter", page.url()).toString());
      await page.locator(".profile-door input").waitFor();
    },
    after: endProfiles,
  },
  {
    name: "profiles-menu",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await people(page);
      await page.locator(".profile-chip").waitFor({ state: "attached" });
    },
    after: endProfiles,
  },
];
