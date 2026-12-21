import { expect, test } from "@playwright/test";

test("the person keeps the computer awake from the settings, and the choice stays", async ({ page }) => {
  await page.goto("/settings");
  const keepAwake = page.getByRole("switch", { name: "Keep this computer awake" });
  await expect(keepAwake).toHaveAttribute("aria-checked", "false");
  await keepAwake.click();
  await expect(keepAwake).toHaveAttribute("aria-checked", "true");
  await page.reload();
  await expect(keepAwake).toHaveAttribute("aria-checked", "true");
  await keepAwake.click();
  await expect(keepAwake).toHaveAttribute("aria-checked", "false");
});
