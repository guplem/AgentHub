import { expect, type Page } from "@playwright/test";
import { pickEngine, ready, setEngine } from "../engines-demo.ts";
import type { Screen } from "../screen.ts";
import { changeSetup, endSetup, startSetup } from "../setup-demo.ts";

type Do = (page: Page) => Promise<void>;
const parts = ["ai", "backups", "agent", "phone", "computer"] as const;
const post = (page: Page, path: string, data: object): Promise<unknown> =>
  page.request.post(new URL(path, page.url()).toString(), { data });
const primary = (page: Page): Promise<void> => page.locator(".ui-card .ui-button--primary").last().click();

// One step of the setup: the parts before it are done, then `then` brings the state to show.
function step(name: string, part: (typeof parts)[number] | "ready", then: Do): Screen {
  return {
    name: `setup-${name}`,
    path: "/help",
    fullPage: true,
    prepare: async (page) => {
      await startSetup(page);
      const before = part === "ready" ? parts : parts.slice(0, parts.indexOf(part));
      // The phone stays for later, so the map shows all three states.
      for (const each of before)
        await changeSetup(page, { do: "settle", part: each, as: each === "phone" ? "skipped" : "done" });
      await page.goto(new URL("/setup", page.url()).toString());
      await page.locator("h1").waitFor();
      await then(page);
    },
    after: endSetup,
  };
}

const pickPi: Do = async (page) => {
  await page.locator(".engine-card").first().waitFor();
  await pickEngine(page, "pi");
  await page.locator('.setup__count[data-step="1"]').waitFor();
};

const login =
  (engine: "claude-code" | "codex" | "antigravity" | "pi", shows: string): Do =>
  async (page) => {
    await setEngine(page, engine, { installed: true, loggedIn: false });
    await page.locator(".engine-card").first().waitFor();
    await pickEngine(page, engine);
    // The new state comes as an event: wait for the login step.
    await page.locator('.setup__count[data-step="2"]').waitFor();
    await primary(page);
    await page.locator(shows).first().waitFor();
  };

const check: Do = async (page) => {
  await setEngine(page, "claude-code", ready);
  await page.locator(".engine-card__state--ready").waitFor();
  await pickEngine(page, "claude-code");
  await primary(page);
  await page.locator(".engine-ok").waitFor();
};

const choice =
  (index: number, shows: string): Do =>
  async (page) => {
    await page.locator(".setup-actions .ui-button--ghost").first().click();
    if (index >= 0) await page.locator(".setup-choice").nth(index).click();
    await page.locator(shows).first().waitFor();
  };

const phone =
  (stage: string, shows: string): Do =>
  async (page) => {
    await primary(page);
    await post(page, "/api/remote/fake", { stage });
    await page.locator(shows).first().waitFor();
  };

// The answers about a safe place: one of the cloud folders, or a folder of the demo's computer.
const cloud =
  (index: number): Do =>
  async (page) => {
    await page.locator(".backups-option").nth(index).click();
    await page.locator(".backups-safe").waitFor();
  };

const folder =
  (name: string): Do =>
  async (page) => {
    await page.locator(".backups-option").last().click();
    await page.locator(".folder-picker__row", { hasText: name }).click();
    await page.locator(".folder-picker__name", { hasText: name }).waitFor();
    await page.locator("dialog[open] .ui-button--primary").last().click();
    await page.locator(".backups-safe").waitFor();
  };

export const screens: readonly Screen[] = [
  step("ai-choose", "ai", (page) => page.locator(".engine-card").first().waitFor()),
  step("ai-install", "ai", pickPi),
  step("ai-install-failed", "ai", async (page) => {
    await setEngine(page, "pi", { installed: false, loggedIn: false, installFails: true });
    await pickPi(page);
    await primary(page);
    await page.locator(".engine-problem").waitFor();
  }),
  step("ai-login-claude", "ai", login("claude-code", ".engine-option")),
  step("ai-login-code", "ai", async (page) => {
    await login("claude-code", ".engine-option")(page);
    await page.locator(".engine-option").first().click();
    await page.locator(".ui-field").first().waitFor();
  }),
  step("ai-login-device", "ai", login("codex", ".engine-code")),
  step("ai-login-browser", "ai", login("antigravity", ".engine-waiting")),
  step("ai-login-key", "ai", login("pi", ".engine-option")),
  step("ai-check", "ai", check),
  step("agent-here", "agent", (page) => page.locator(".setup-good").waitFor()),
  step("agent-choose", "agent", choice(-1, ".agents-suggestion")),
  step("agent-create", "agent", choice(0, ".agents-create__ideas")),
  step("agent-add", "agent", choice(1, ".agents-create__actions")),
  step("agent-restore", "agent", choice(2, ".backups-option")),
  step("phone", "phone", (page) => page.locator(".setup-actions").waitFor()),
  step("phone-install", "phone", phone("missing", ".remote-setup")),
  step("phone-sign-in", "phone", phone("needs_login", '.remote-setup a[href*="login"]')),
  step("phone-failed", "phone", phone("refused", '.remote-setup [role="alert"]')),
  step("phone-ready", "phone", phone("ready", ".remote-qr")),
  step("backups", "backups", (page) => page.locator(".backups-option").nth(2).waitFor()),
  step("backups-online", "backups", cloud(1)),
  step("backups-found", "backups", async (page) => {
    await cloud(0)(page);
    await primary(page);
    await page.locator(".backups-found").waitFor();
  }),
  step("backups-ask", "backups", folder("Pictures")),
  step("backups-same-disk", "backups", async (page) => {
    await folder("Pictures")(page);
    await page.locator(".backups-safe .ui-button").nth(1).click();
    await page.locator(".backups-safe .ui-button--primary").waitFor();
  }),
  step("backups-disk", "backups", folder("Backup disk")),
  step("backups-only-disk", "backups", async (page) => {
    await folder("Backup disk")(page);
    await page.locator(".backups-safe .ui-button").nth(1).click();
    await expect(page.locator(".backups-safe .ui-button")).toHaveCount(3);
  }),
  step("backups-done", "backups", async (page) => {
    await post(page, "/api/backups/demo", { scene: "real" });
    // The questions stay open while the page shows them, so it starts again.
    await page.reload();
    await expect(page.locator('.backups-state[data-state="safe"]')).toBeVisible();
  }),
  step("ideas", "agent", async (page) => {
    // Only a phone hides the ideas behind a line.
    const line = page.locator(".setup-ideas__line");
    if (await line.isVisible()) await line.click();
    await page.locator(".setup-ideas__idea").first().waitFor();
  }),
  step("computer", "computer", (page) => page.locator('[role="switch"]').first().waitFor()),
  step("ready", "ready", (page) => page.locator(".setup-ready .ui-button--primary").waitFor()),
];
