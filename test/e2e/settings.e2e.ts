import { expect, test, type Locator, type Page } from "@playwright/test";
import { ready, setEngine } from "./engines-demo.ts";

const mark = "Something needs your attention";

const row = (page: Page, area: string): Locator => page.locator(`[data-area="${area}"]`);

test("all is well: a short list with the state of each area, and each leads to its page", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(row(page, "ai")).toContainText("Claude");
  await expect(row(page, "backups")).toContainText("Invoices is not copied");
  await expect(row(page, "devices")).toContainText("2 devices, not connected now");
  await expect(row(page, "computer")).toContainText("Starts with the computer");
  await expect(row(page, "look")).toContainText("Like my device");
  await expect(page.getByRole("img", { name: mark })).toHaveCount(0);
  for (const [area, title] of [
    ["ai", "AI"],
    ["devices", "Other devices"],
    ["notifications", "Notifications"],
    ["backups", "Backups"],
    ["computer", "This computer"],
    ["look", "Look and language"],
  ] as const) {
    await row(page, area).click();
    await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
    await page.goBack();
  }
});

test("the list fits a laptop, and nearly a phone", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 640 });
  await page.goto("/settings");
  await expect(row(page, "setup")).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(row(page, "look")).toBeInViewport({ ratio: 1 });
});

test("the colours and the language change at once on their own page", async ({ page }) => {
  await page.goto("/settings/look");
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("radio", { name: "Español" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Aspecto e idioma" })).toBeVisible();
  await page.getByRole("link", { name: "Ajustes" }).first().click();
  await expect(row(page, "look")).toContainText("Oscuro · Español");
});

test("a login that ended shows a red mark, and one tap leads to that login", async ({ page }) => {
  await page.goto("/");
  await page.request.put("/api/engines/default", { data: { engine: "codex" } });
  await setEngine(page, "codex", { installed: true, loggedIn: false });
  try {
    // The mark comes by itself, with no reload.
    await expect(page.getByRole("img", { name: mark })).toBeVisible();
    await page.getByRole("navigation").getByRole("link", { name: "Settings" }).click();
    await expect(page.getByText("ChatGPT asks you to sign in again")).toBeVisible();
    await expect(page.locator(".settings-problem .engine-logo img")).toBeVisible();
    await expect(row(page, "ai").getByRole("img", { name: mark })).toBeVisible();
    await expect(row(page, "backups").getByRole("img", { name: mark })).toHaveCount(0);
    await page.getByRole("link", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Sign in to ChatGPT" })).toBeVisible();
  } finally {
    await setEngine(page, "codex", ready);
    await page.request.put("/api/engines/default", { data: { engine: null } });
  }
  await expect(page.getByRole("img", { name: mark })).toHaveCount(0);
});

test("a login problem in a chat leads to the AI that ran it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Class helper/ }).click();
  await page.getByRole("tab", { name: "Chat" }).click();
  await page.getByRole("textbox").last().fill("login please");
  await page.getByRole("textbox").last().press("Enter");
  await page.getByRole("link", { name: "Sign in again" }).click();
  await expect(page).toHaveURL(/\/settings\/engines\/claude-code$/);
});

test("a backup problem shows once, with one button to its fix", async ({ page }) => {
  await page.goto("/settings");
  try {
    await page.request.post("/api/backups/demo", { data: { scene: "full" } });
    await expect(page.getByText("There is a problem with your backup")).toHaveCount(1);
    await page.getByRole("link", { name: "See what to do" }).click();
    await expect(page.getByText("It is full.", { exact: false })).toBeVisible();
  } finally {
    await page.request.post("/api/backups/demo", { data: { scene: "real" } });
  }
});
