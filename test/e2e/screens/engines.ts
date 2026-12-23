import { expect, type Page } from "@playwright/test";
import type { Screen } from "../screen.ts";
import { pickEngine, ready, setEngine } from "../engines-demo.ts";

const engines = ["claude-code", "codex", "antigravity", "pi"] as const;

async function allReady(page: Page): Promise<void> {
  for (const engine of engines) await setEngine(page, engine, ready);
}

async function cards(page: Page): Promise<void> {
  await expect(page.locator(".engine-card").first()).toBeVisible();
}

// Starts a login and waits for its first step.
async function login(page: Page, engine: (typeof engines)[number], shows: string): Promise<void> {
  await setEngine(page, engine, { installed: true, loggedIn: false });
  await page.reload();
  await cards(page);
  await pickEngine(page, engine);
  await page.locator(".ui-card .ui-button--primary").last().click();
  await expect(page.locator(shows).first()).toBeVisible();
}

export const screens: readonly Screen[] = [
  {
    name: "engines-choose",
    path: "/settings/engines",
    fullPage: true,
    prepare: async (page: Page): Promise<void> => {
      await setEngine(page, "pi", { installed: false, loggedIn: false });
      await page.reload();
      await cards(page);
    },
    after: allReady,
  },
  {
    name: "engines-install",
    path: "/settings/engines",
    fullPage: true,
    prepare: async (page: Page): Promise<void> => {
      await setEngine(page, "pi", { installed: false, loggedIn: false });
      await page.reload();
      await cards(page);
      await pickEngine(page, "pi");
      await expect(page.locator(".ui-steps")).toBeVisible();
    },
    after: allReady,
  },
  {
    name: "engines-install-failed",
    path: "/settings/engines",
    fullPage: true,
    prepare: async (page: Page): Promise<void> => {
      await setEngine(page, "pi", { installed: false, loggedIn: false, installFails: true });
      await page.reload();
      await cards(page);
      await pickEngine(page, "pi");
      await page.locator(".ui-card .ui-button--primary").last().click();
      await expect(page.locator(".engine-problem")).toBeVisible();
    },
    after: allReady,
  },
  {
    name: "engines-login-claude",
    path: "/settings/engines",
    fullPage: true,
    prepare: (page: Page): Promise<void> => login(page, "claude-code", ".engine-option"),
    after: allReady,
  },
  {
    name: "engines-login-code",
    path: "/settings/engines",
    fullPage: true,
    prepare: async (page: Page): Promise<void> => {
      await login(page, "claude-code", ".engine-option");
      await page.locator(".engine-option").first().click();
      // The field for the code comes after the page to sign in.
      await page.locator('.ui-card a[href*="login"]').waitFor();
      await page.locator(".ui-card .ui-button--ghost").first().click();
      await expect(page.locator(".ui-field").first()).toBeVisible();
    },
    after: allReady,
  },
  {
    name: "engines-login-device",
    path: "/settings/engines",
    fullPage: true,
    prepare: (page: Page): Promise<void> => login(page, "codex", ".engine-code"),
    after: allReady,
  },
  {
    name: "engines-login-choose",
    path: "/settings/engines",
    fullPage: true,
    prepare: (page: Page): Promise<void> => login(page, "pi", ".engine-option"),
    after: allReady,
  },
  {
    name: "engines-sign-out",
    path: "/settings/engines/claude-code",
    prepare: async (page: Page): Promise<void> => {
      await page.locator(".page > .stack > .ui-button--ghost").click();
      await expect(page.locator("dialog[open]")).toBeVisible();
    },
  },
  {
    name: "engines-check-ok",
    path: "/settings/engines",
    fullPage: true,
    prepare: async (page: Page): Promise<void> => {
      await allReady(page);
      await page.reload();
      await cards(page);
      await pickEngine(page, "claude-code");
      await page.locator(".ui-card .ui-button--primary").last().click();
      await expect(page.locator(".engine-works")).toBeVisible();
    },
  },
];
