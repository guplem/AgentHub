import { expect, test } from "@playwright/test";

// The demo runs a scripted Tailscale; each test starts it at "not installed".
test.beforeEach(async ({ request }) => {
  await request.post("/api/remote/fake", { data: { stage: "missing" } });
});
test.afterAll(async ({ request }) => {
  await request.post("/api/remote/fake", { data: { stage: "missing" } });
});

test("the guided setup moves on by itself and ends with the address and a QR code", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await page.getByRole("navigation").getByRole("link", { name: "Other devices" }).click();
  await expect(page.getByRole("heading", { name: "Open on another device" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Install Tailscale" })).toBeVisible();
  await expect(page.getByText("Step 1 of 5")).toBeVisible();

  for (const [stage, heading] of [
    ["stopped", "Open Tailscale"],
    ["needs_login", "Sign in to Tailscale"],
    ["no_https", "Turn on secure connections"],
    ["refused", "Agent Hub could not be shared yet"],
    ["ready", "Now on your phone"],
  ] as const) {
    await request.post("/api/remote/fake", { data: { stage } });
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
  await expect(page.getByText("person@example.com")).toBeVisible();
  const { port } = new URL(page.url());
  await expect(page.getByTestId("address").first()).toHaveText(`https://home-pc.tail1234.ts.net:${port}`);
  await expect(page.getByTestId("address").last()).toHaveText(`http://localhost:${port}`);
  await expect(page.getByRole("img", { name: "QR code of the address" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("img", { name: "QR code of the address" })).toBeVisible();
});

test("settings lead to the screen", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("link", { name: "Open on another device" }).click();
  await expect(page.getByRole("heading", { name: "Open on another device" })).toBeVisible();
});
