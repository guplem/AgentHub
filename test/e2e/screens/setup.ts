import { expect, type Page } from "@playwright/test";
import { pickEngine, ready, setEngine } from "../engines-demo.ts";
import type { Screen } from "../screen.ts";
import { changeSetup, endSetup, startSetup } from "../setup-demo.ts";

type Do = (page: Page) => Promise<void>;
const parts = ["ai", "backups", "agent", "phone", "computer"] as const;
const post = (page: Page, path: string, data: object): Promise<unknown> =>
  page.request.post(new URL(path, page.url()).toString(), { data });
const primary = (page: Page): Promise<void> =>
  page.locator(".setup__step .ui-button--primary").first().click();

// One step of the setup: the parts before it are done, then `then` brings the state to show.
function step(name: string, part: (typeof parts)[number] | "ready", then: Do, welcome = false): Screen {
  return {
    name: `setup-${name}`,
    path: "/help",
    fullPage: true,
    prepare: async (page) => {
      await startSetup(page, welcome);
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
  await pickEngine(page, "pi");
  await page.locator('.setup__count [data-step="1"]').waitFor();
};

const login =
  (engine: "claude-code" | "codex" | "antigravity" | "pi", shows: string): Do =>
  async (page) => {
    await setEngine(page, engine, { installed: true, loggedIn: false });
    await pickEngine(page, engine);
    // The new state comes as an event: wait for the login step.
    await page.locator('.setup__count [data-step="2"]').waitFor();
    await primary(page);
    await page.locator(shows).first().waitFor();
  };

// The question about the AI when these are ready on the computer.
const have =
  (engines: readonly ("claude-code" | "codex")[], shows: string): Do =>
  async (page) => {
    for (const engine of engines) await setEngine(page, engine, ready);
    await page.reload();
    await page.locator(shows).first().waitFor();
  };

const check: Do = async (page) => {
  await have(["claude-code"], ".setup-actions")(page);
  await primary(page);
  await page.locator(".engine-works .ui-button--primary").waitFor();
};

// The demo has agents already: "Add one more", then the way there.
const agent =
  (click: string | null, shows: string): Do =>
  async (page) => {
    await page.locator(".setup-quiet").first().click();
    await page.locator(".agents-suggestion").waitFor();
    if (click !== null) {
      if (click.startsWith(".setup-choice")) await page.locator(".ui-disclosure__line").last().click();
      await page.locator(click).first().click();
    }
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
    await page
      .locator('.folder-picker__way [aria-current], .folder-picker__place[aria-pressed="true"]', {
        hasText: name,
      })
      .waitFor();
    await page.locator("dialog[open] .ui-button--primary").last().click();
    await page.locator(".backups-safe").waitFor();
  };

// The wait for the computer, held here for as long as the picture takes.
const waits: Screen = {
  name: "setup-waits",
  path: "/help",
  fullPage: true,
  prepare: async (page) => {
    await startSetup(page);
    await page.route("**/api/engines", () => undefined);
    await page.goto(new URL("/setup", page.url()).toString());
    await page.locator(".setup__step .ui-spinner").waitFor();
    await page.waitForFunction(() =>
      document.getAnimations().every((each) => each.effect?.getTiming().iterations === Infinity),
    );
  },
  after: endSetup,
};

export const screens: readonly Screen[] = [
  waits,
  step("welcome", "ai", (page) => page.locator(".scene").waitFor(), true),
  step("language", "ai", async (page) => {
    await page.locator(".language-picker [role=combobox]").click();
    await page.locator(".language-picker [role=option]").first().waitFor();
  }),
  step("ai-known", "ai", async (page) => {
    // One of them is there, and only needs a sign-in.
    await setEngine(page, "codex", { installed: true, loggedIn: false });
    await page.locator(".engine-card__state").waitFor();
  }),
  step("ai-one-ready", "ai", have(["claude-code"], ".setup-actions")),
  step("ai-two-ready", "ai", have(["claude-code", "codex"], ".engine-card")),
  step("ai-install", "ai", pickPi),
  step("ai-install-wait", "ai", async (page) => {
    await setEngine(page, "pi", { installed: false, loggedIn: false, installWaits: true });
    await pickPi(page);
    await primary(page);
    await page.locator(".ui-meanwhile .scene").waitFor();
  }),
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
    await page.locator('a[href*="login"]').waitFor();
  }),
  step("ai-login-paste", "ai", async (page) => {
    await login("claude-code", ".engine-option")(page);
    await page.locator(".engine-option").first().click();
    await page.locator('a[href*="login"]').waitFor();
    await page.locator(".setup__step .ui-button--ghost").first().click();
    await page.locator(".ui-field").first().waitFor();
  }),
  step("ai-login-device", "ai", login("codex", ".engine-code")),
  step("ai-login-browser", "ai", login("antigravity", ".engine-waiting")),
  step("ai-login-key", "ai", login("pi", ".engine-option")),
  step("ai-check", "ai", check),
  step("agent-here", "agent", (page) => page.locator(".setup-mark").waitFor()),
  step("agent-ideas", "agent", agent(null, ".agents-create__idea")),
  step("agent-other-ways", "agent", async (page) => {
    await agent(null, ".agents-create__idea")(page);
    await page.locator(".ui-disclosure__line").last().click();
  }),
  step("agent-own", "agent", agent(".agents-create__idea--own", "textarea")),
  step("agent-name", "agent", agent(".agents-create__idea", ".agents-create__name")),
  step("agent-place", "agent", async (page) => {
    await agent(".agents-create__idea", ".agents-create__name")(page);
    await primary(page);
    await page.locator(".backups-note").waitFor();
  }),
  step("agent-add", "agent", agent(".setup-choice >> nth=0", ".agents-create__actions")),
  step("agent-restore", "agent", agent(".setup-choice >> nth=1", ".backups-option")),
  step("phone", "phone", (page) => page.locator(".setup-actions").waitFor()),
  step("phone-install", "phone", phone("missing", ".remote-setup")),
  step("phone-sign-in", "phone", phone("needs_login", '.remote-setup a[href*="login"]')),
  step("phone-failed", "phone", phone("refused", ".remote-command")),
  step("phone-ready", "phone", phone("ready", ".remote-qr")),
  step("backups", "backups", (page) => page.locator(".backups-option").nth(2).waitFor()),
  step("backups-alone", "backups", async (page) => {
    await page.route("**/api/backups/choices", (route) => route.fulfill({ json: [] }));
    await page.reload();
    await page.locator(".backups-option").waitFor();
  }),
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
    await page.locator(".setup-mark").waitFor();
  }),
  step("backups-github", "backups", async (page) => {
    await page.locator(".setup-quiet").first().click();
    await page.locator(".backups-github-start").waitFor();
  }),
  {
    ...step("help", "backups", async (page) => {
      await page.locator(".setup-foot .help-link").first().click();
      await page.locator("dialog[open]").waitFor();
    }),
    // The dialog covers the window, not the page.
    fullPage: false,
  },
  step("unfinished", "backups", async (page) => {
    await page.goto(new URL("/settings", page.url()).toString());
    await page.locator(".setup-unfinished").waitFor();
    await page.locator('[data-area="backups"] .ui-row__note').waitFor();
  }),
  step("computer", "computer", (page) => page.locator('[role="switch"]').first().waitFor()),
  step("ready", "ready", (page) => page.locator(".setup-ready .ui-button--primary").waitFor()),
];
