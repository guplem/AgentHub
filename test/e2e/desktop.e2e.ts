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
