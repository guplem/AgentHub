import { expect, test } from "@playwright/test";

test.afterAll(async ({ request }) => {
  await request.post("/api/remote/fake", { data: { stage: "missing" } });
});

test("the page registers its service worker for the whole app", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('.shell__connection[data-connected="true"]')).toBeAttached();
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
  // On the computer this comes later, so it waits behind one line.
  await page.getByText("Put the icon of Agent Hub on your phone").click();
  await page.getByRole("radio", { name: "iPhone" }).check();
  await expect(page.getByText("tap Add to Home Screen, then Add.")).toBeVisible();
  await expect(page.getByText("always open Agent Hub from its home screen icon")).toBeVisible();
  await page.getByRole("radio", { name: "Android" }).check();
  await expect(page.getByText("Open this page in Chrome.")).toBeVisible();
  await page.goto("/settings/notifications");
  await expect(page.getByRole("switch", { name: "Notifications on this device" })).toBeVisible();
});

test("when Agent Hub does not answer on this computer, the page says so calmly and recovers", async ({
  page,
}) => {
  let refuse = true;
  await page.routeWebSocket("**/api/events", (socket) => {
    if (refuse) void socket.close();
    else socket.connectToServer();
  });
  await page.goto("/");
  await expect(page.getByText("Agent Hub does not answer")).toBeVisible({ timeout: 15_000 });
  refuse = false;
  await expect(page.getByText("Agent Hub does not answer")).toBeHidden({ timeout: 15_000 });
});
