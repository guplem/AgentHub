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
  await expect(row(page, "devices")).toContainText("2 devices, cannot connect now");
  await expect(row(page, "computer")).toContainText("Agent Hub starts by itself");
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

test("the list asks the computer for each state once, and not again and again", async ({ page }) => {
  let asked = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/remote/devices")) asked += 1;
  });
  await page.goto("/settings");
  await expect(row(page, "devices")).toContainText("2 devices");
  await row(page, "look").click();
  await page.getByRole("link", { name: "Settings" }).first().click();
  await expect(row(page, "devices")).toContainText("2 devices");
  // Twice for two visits, and twice more at most where React mounts twice.
  expect(asked).toBeLessThanOrEqual(4);
});

test("a state that did not load says so", async ({ page }) => {
  await page.route("**/api/backups", (route) => route.abort());
  await page.goto("/settings");
  await expect(row(page, "backups")).toContainText("Did not load");
});

test("a lost phone can be removed, also while the other devices cannot connect", async ({ page }) => {
  await page.goto("/settings");
  await row(page, "devices").click();
  await page.getByRole("link", { name: /^Added devices/ }).click();
  await expect(page.getByRole("button", { name: "Remove iPhone, Safari" })).toBeVisible();
});

test("the list fits a laptop, and a phone shows what matters most", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 640 });
  await page.goto("/settings");
  await expect(row(page, "setup")).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 360, height: 740 });
  for (const area of ["ai", "profiles", "devices", "backups"])
    await expect(row(page, area)).toBeInViewport({ ratio: 1 });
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
    await expect(row(page, "ai")).toContainText("ChatGPT needs your attention");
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

test("a finished setup asks before it runs again, and then has a plain way out", async ({ page }) => {
  await page.goto("/settings");
  await page.locator('[data-area="setup"]').click();
  const dialog = page.getByRole("dialog", { name: "Run the setup again?" });
  await dialog.getByRole("button", { name: "No" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/settings$/);
  await page.locator('[data-area="setup"]').click();
  await dialog.getByRole("button", { name: "Yes, run it again" }).click();
  await expect(page).toHaveURL(/setup$/);
  await expect(page.getByRole("button", { name: "Leave and finish later" })).toHaveCount(0);
  await page.getByRole("button", { name: "Leave", exact: true }).click();
  await expect(page.locator(".agents-grid")).toBeVisible();
});
