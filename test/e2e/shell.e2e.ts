import { expect, test } from "@playwright/test";

test("the home page shows my agents, and does not say that this computer is connected", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "My agents" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^(New messages )?Class helper/ })).toBeVisible();
  await expect(page.locator('.shell__connection[data-connected="true"]')).toBeAttached();
  await expect(page.getByText("Connected to your computer")).toHaveCount(0);
});

test("the menu leads to the settings, and an unknown address says so", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation").getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.goto("/nowhere");
  await expect(page.getByRole("heading", { name: "This page does not exist" })).toBeVisible();
});

test("a chosen theme stays after a reload", async ({ page }) => {
  await page.goto("/settings/look");
  await page.getByRole("radio", { name: "Dark" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the theme follows the system by default", async ({ browser }) => {
  const page = await browser.newPage({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.close();
});

test("the language follows the device, and a chosen one wins", async ({ browser }) => {
  const page = await browser.newPage({ locale: "es-ES" });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Mis agentes" })).toBeVisible();
  await page.goto("/settings/look");
  await page.getByRole("radio", { name: "Català" }).check();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Els meus agents" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "ca");
  await page.close();
});

test("a tap on the page that is open adds no step to go back", async ({ page }) => {
  await page.goto("/");
  const help = page.getByRole("navigation", { name: "Main menu" }).getByRole("link", { name: "Help" });
  await help.click();
  await expect(page.getByRole("heading", { level: 1, name: "Help" })).toBeVisible();
  await help.click();
  await help.click();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "My agents" })).toBeVisible();
});
