import { expect, test } from "@playwright/test";

test("the app loads everything from the computer, fonts included", async ({ page, baseURL }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith(baseURL ?? "") && !request.url().startsWith("data:"))
      outside.push(request.url());
  });
  await page.goto("/kit");
  await expect(page.getByRole("heading", { name: "Component kit" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.fonts.check("800 16px Nunito"))).toBe(true);
  await page.evaluate(() => document.fonts.ready);
  expect(outside).toEqual([]);
});

test("the manifest icons are images", async ({ request }) => {
  const response = await request.get("/assets/icons/icon-192.png");
  expect(response.headers()["content-type"]).toContain("image/png");
});
