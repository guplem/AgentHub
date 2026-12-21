import { expect, test } from "@playwright/test";

test("the kit page shows every group of components", async ({ page }) => {
  await page.goto("/kit");
  for (const name of ["Buttons", "Cards", "Tabs", "Fields", "Switches", "Dialog", "Progress", "Agents"]) {
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
});

test("the dialog opens, and Escape closes it", async ({ page }) => {
  await page.goto("/kit");
  await page.getByRole("button", { name: "Open the dialog" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("an error message stays until it is closed", async ({ page }) => {
  await page.goto("/kit");
  await page.getByRole("button", { name: "Show error" }).click();
  const toast = page.locator(".ui-toast--error");
  await expect(toast).toBeVisible();
  await toast.getByRole("button").click();
  await expect(toast).toBeHidden();
});

test("an error shown from an open dialog can be read and closed", async ({ page }) => {
  await page.goto("/kit");
  await page.getByRole("button", { name: "Open the dialog" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  const toast = page.getByRole("alert");
  await expect(toast).toBeVisible();
  await toast.getByRole("button").click();
  await expect(toast).toBeHidden();
  await expect(page.getByRole("dialog")).toBeVisible();
});
