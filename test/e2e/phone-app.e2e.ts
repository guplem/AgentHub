import { expect, test } from "@playwright/test";

test.afterAll(async ({ request }) => {
  await request.post("/api/remote/fake", { data: { stage: "missing" } });
});

test("the page registers its service worker for the whole app", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").getByText("Connected to your computer")).toBeVisible();
  const script = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return { url: registration.active?.scriptURL ?? "", scope: registration.scope };
  });
  expect(script.url).toMatch(/\/api\/remote\/sw\.js$/);
  expect(new URL(script.scope).pathname).toBe("/");
});

test("once ready, the screen helps to install the app and offers notifications", async ({
  page,
  request,
}) => {
  await request.post("/api/remote/fake", { data: { stage: "ready" } });
  await page.goto("/connect");
  await expect(page.getByRole("heading", { name: "Add Agent Hub to your home screen" })).toBeVisible();
  await page.getByRole("radio", { name: "iPhone" }).check();
  await expect(page.getByText("Tap Add to Home Screen, then Add.")).toBeVisible();
  await expect(page.getByText("notifications work only in the app on the home screen")).toBeVisible();
  await page.getByRole("radio", { name: "Android" }).check();
  await expect(page.getByText("Open this page in Chrome.")).toBeVisible();
  await expect(page.getByRole("switch", { name: "Notifications on this device" })).toBeVisible();
});

test("when the computer cannot be reached, the page says so calmly and recovers", async ({ page }) => {
  let refuse = true;
  await page.routeWebSocket("**/api/events", (socket) => {
    if (refuse) void socket.close();
    else socket.connectToServer();
  });
  await page.goto("/");
  await expect(page.getByText("Your computer cannot be reached")).toBeVisible({ timeout: 15_000 });
  refuse = false;
  await expect(page.getByRole("status").getByText("Connected to your computer")).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText("Your computer cannot be reached")).toBeHidden();
});
