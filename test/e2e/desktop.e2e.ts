import { expect, test } from "@playwright/test";

test("the person keeps the computer awake from the settings, and the choice stays", async ({ page }) => {
  await page.goto("/settings");
  await page.locator('[data-area="computer"]').click();
  const keepAwake = page.getByRole("switch", { name: "Keep this computer awake" });
  await expect(keepAwake).toHaveAttribute("aria-checked", "false");
  await keepAwake.click();
  await expect(keepAwake).toHaveAttribute("aria-checked", "true");
  await page.reload();
  await expect(keepAwake).toHaveAttribute("aria-checked", "true");
  await keepAwake.click();
  await expect(keepAwake).toHaveAttribute("aria-checked", "false");
});

test("the person sees the version, and checks for a new one with one tap", async ({ page }) => {
  await page.goto("/settings/computer");
  // "Up to date · Version …" once the server has looked by itself, a minute after its start.
  await expect(page.getByText(/^(Up to date · )?Version /)).toBeVisible();
  await expect(page.getByRole("switch", { name: "Update automatically" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.getByRole("button", { name: "Check for updates" }).click();
  await expect(page.getByText("You have the newest version.")).toBeVisible();
});

test("the end of the settings has the version, and a dialog that looks for a new one", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Check for updates" }).click();
  const dialog = page.getByRole("dialog", { name: "Updates" });
  await expect(dialog.getByText("You have the newest version.")).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).last().click();
  await expect(dialog).toBeHidden();
});

test("a new version waits for the person to install it or to cancel", async ({ page }) => {
  const asked: string[] = [];
  let checked = false;
  let phase = "idle";
  await page.route("**/api/updates/*", async (route) => {
    const name = route.request().url().split("/").at(-1) ?? "";
    if (route.request().method() === "POST") asked.push(`${name} ${route.request().postData() ?? ""}`);
    if (name === "now") phase = "installing";
    await route.fulfill({
      json: {
        current: "1.0.0",
        unavailable: null,
        auto: true,
        phase,
        latest: checked ? "9.9.9" : null,
        available: checked,
        lastCheckAt: checked ? new Date().toISOString() : null,
        failingSince: null,
        failedAt: null,
      },
    });
  });
  await page.goto("/settings");
  await expect(page.getByText("Version 1.0.0", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Check for updates" }).click();
  const dialog = page.getByRole("dialog", { name: "Updates" });
  const install = dialog.getByRole("button", { name: "Install" });
  await expect(dialog.getByText("Looking for a new version…")).toBeVisible();
  await expect(install).toBeDisabled();
  checked = true;
  await expect(install).toBeEnabled();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeVisible();
  expect(asked).toEqual(['check {"install":false}']);
  await install.click();
  await expect(dialog.getByText("Installing version 9.9.9…")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toHaveCount(0);
  expect(asked.at(-1)).toBe("now {}");
});
