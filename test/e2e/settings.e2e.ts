import { expect, test } from "@playwright/test";
import { ready, setEngine } from "./engines-demo.ts";

const mark = "Something needs your attention";

test("all is well: no red mark, and every area has its card and its page", async ({ page }) => {
  await page.goto("/settings");
  const headings = ["AI", "Other devices and notifications", "Backups", "This computer", "Appearance"];
  for (const name of headings) await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByRole("img", { name: mark })).toHaveCount(0);
  await page.getByRole("link", { name: "Change or check the AI" }).click();
  await expect(page.getByRole("heading", { name: "AI", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).first().click();
  await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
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
    await expect(page.locator('[data-area="ai"]')).toHaveAttribute("data-broken", "true");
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
