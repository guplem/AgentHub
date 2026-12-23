import { expect, test } from "@playwright/test";
import { pickEngine, ready, setEngine } from "./engines-demo.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/settings/engines");
});

test.afterEach(async ({ page }) => {
  for (const engine of ["claude-code", "codex", "antigravity", "pi"]) await setEngine(page, engine, ready);
  await page.request.put("/api/engines/default", { data: { engine: null } });
});

test("install Pi, sign in with a key, check, and use it", async ({ page }) => {
  await setEngine(page, "pi", { installed: false, loggedIn: false });
  await page.goto("/settings/engines");
  await pickEngine(page, "pi");
  await page.getByRole("button", { name: "Install" }).click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.locator(".engine-option", { hasText: "OpenRouter" }).click();
  await page.getByLabel("OpenRouter key").fill("sk-or-example");
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByText("Pi (advanced) works")).toBeVisible();
  await page.getByRole("button", { name: "Use for my agents" }).click();
  await expect(page.getByText("Your agents use Pi (advanced).")).toBeVisible();
});

test("a wrong code says what to do, and the right one logs in", async ({ page }) => {
  await setEngine(page, "claude-code", { installed: true, loggedIn: false });
  await page.goto("/settings/engines");
  await pickEngine(page, "claude-code");
  await page.getByRole("button", { name: "Sign in" }).click();
  // The subscription comes first, then the Console.
  await expect(page.locator(".engine-option").first()).toContainText("I already pay for Claude: Pro or Max");
  await page.locator(".engine-option").first().click();
  // The field for the code comes once it has a use.
  await expect(page.getByRole("link", { name: "Open the sign-in page" })).toBeVisible();
  await expect(page.getByLabel("Code from the sign-in page")).toHaveCount(0);
  await page.getByRole("button", { name: "I have the code" }).click();
  await page.getByLabel("Code from the sign-in page").fill("wrong");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("That code or key did not work.", { exact: false })).toBeVisible();
  await page.getByLabel("Code from the sign-in page").fill("abc123");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("button", { name: "Check" })).toBeVisible();
});

test("sign out says what stops, and another account can sign in", async ({ page }) => {
  await pickEngine(page, "codex");
  await page.getByRole("button", { name: "Sign out" }).click();
  const question = page.getByRole("dialog");
  await expect(question).toContainText("The agents that use ChatGPT stop answering");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Check" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await question.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("You signed out of ChatGPT.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "ChatGPT" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator(".engine-code")).toBeVisible();
});

test("a failed install says what happened, and the retry works", async ({ page }) => {
  await setEngine(page, "codex", { installed: false, loggedIn: false, installFails: true });
  await page.goto("/settings/engines");
  await pickEngine(page, "codex");
  await page.getByRole("button", { name: "Install" }).click();
  await expect(page.getByRole("alert")).toContainText("could not reach the internet");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

test("a picked AI shows only its own steps, and the way back shows the list", async ({ page }) => {
  await page.goto("/settings/engines");
  await pickEngine(page, "claude-code");
  await expect(page.locator(".engine-card")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Check" })).toBeInViewport();
  await expect(page).toHaveURL(/\/settings\/engines\/claude-code$/);
  // It is ready and in use, so nothing says that a step is missing.
  await expect(page.getByText("Your agents use Claude.")).toBeVisible();
  await expect(page.locator(".ui-steps")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Claude" })).toBeFocused();
  await page.getByRole("link", { name: "AI", exact: true }).click();
  // Pi is for experts, so it waits behind one line.
  await expect(page.locator(".engine-card:visible")).toHaveCount(3);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Claude" })).toBeVisible();
});

test("the usual account comes first, and the other ways wait behind one line", async ({ page }) => {
  await setEngine(page, "claude-code", { installed: true, loggedIn: false });
  await page.goto("/settings/engines");
  await pickEngine(page, "claude-code");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator(".engine-option:visible")).toHaveCount(1);
  await page.getByText("More ways to sign in").click();
  await expect(page.getByRole("button", { name: "I pay Anthropic by use" })).toBeVisible();
});

test("the AI in use looks chosen, and one that is ready does not", async ({ page }) => {
  await page.request.put("/api/engines/default", { data: { engine: "codex" } });
  try {
    await page.goto("/settings/engines");
    await expect(page.locator('.engine-card[data-used="true"]')).toHaveCount(1);
    await expect(page.locator('.engine-card[data-engine="codex"]')).toHaveAttribute("data-used", "true");
    // An expert's AI comes out of its line once the agents use it.
    await page.request.put("/api/engines/default", { data: { engine: "pi" } });
    await expect(page.locator('.engine-card[data-engine="pi"]')).toBeVisible();
  } finally {
    await page.request.put("/api/engines/default", { data: { engine: null } });
  }
});
