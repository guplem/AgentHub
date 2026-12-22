import { expect, test } from "@playwright/test";

test("the help lists the questions, and each one has a page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation").getByRole("link", { name: "Help" }).click();
  const questions = page.locator(".help-list__item");
  await expect(questions).toHaveCount(8);
  for (const title of await questions.allInnerTexts()) {
    await page.locator(".help-list__item", { hasText: title.trim() }).click();
    await expect(page.getByRole("heading", { level: 1, name: title.trim() })).toBeVisible();
    await page.getByRole("link", { name: "All questions" }).click();
  }
});

test("the privacy page says where the words go", async ({ page }) => {
  await page.goto("/help/privacy");
  await expect(page.getByText("go to the company of your AI program", { exact: false })).toBeVisible();
});

test("a screen where a person may be lost leads to its page", async ({ page }) => {
  await page.goto("/connect");
  await page.getByRole("link", { name: "How do I use it from my phone?" }).click();
  await expect(page).toHaveURL(/\/help\/phone$/);
  await page.goto("/help/nothing");
  await expect(page.locator(".help-list__item")).toHaveCount(8);
});
