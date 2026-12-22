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
  await expect(page.getByRole("heading", { level: 1, name: "Other devices" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Install Tailscale" })).toBeVisible();
  await expect(page.getByText("Step 1 of 5")).toBeVisible();

  for (const [stage, heading] of [
    ["stopped", "Open Tailscale"],
    ["needs_login", "Sign in to Tailscale"],
    ["no_https", "Turn on secure connections"],
    ["refused", "Give Agent Hub permission"],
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

test("a refused permission first says how to give it, with the line only for Linux", async ({
  page,
  request,
}) => {
  await request.post("/api/remote/fake", { data: { stage: "refused" } });
  await page.goto("/connect");
  await expect(page.getByRole("heading", { name: "Give Agent Hub permission" })).toBeVisible();
  await expect(page.getByText("sudo tailscale", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy" }).first()).toBeVisible();
  await expect(page.getByText("serve config denied", { exact: false })).toBeHidden();
  await page.getByRole("button", { name: "I did it" }).click();
  await expect(page.getByText("It does not work yet.", { exact: false })).toBeVisible();

  await request.post("/api/remote/fake", { data: { stage: "refused_account" } });
  await expect(page.getByText("Sign out there.", { exact: false })).toBeVisible();
  await expect(page.getByText("sudo tailscale", { exact: false })).toHaveCount(0);
});

test("a press on a step that is not done says so, and the next step clears it", async ({ page, request }) => {
  await page.goto("/connect");
  await page.getByRole("button", { name: "I installed it" }).click();
  await expect(page.getByRole("button", { name: "Looking…" })).toBeVisible();
  const answer = page.getByText("Agent Hub does not find Tailscale yet.", { exact: false });
  await expect(answer).toBeVisible();
  await request.post("/api/remote/fake", { data: { stage: "stopped" } });
  await expect(page.getByRole("heading", { name: "Open Tailscale" })).toBeVisible();
  await expect(answer).toHaveCount(0);
});

test("the list of devices has a way back and a way to connect one more", async ({ page }) => {
  await page.goto("/connect/devices");
  await page.getByRole("link", { name: "Connect another device" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Other devices" })).toBeVisible();
  await page.goBack();
  await page.getByRole("main").getByRole("link", { name: "Other devices" }).click();
  await expect(page).toHaveURL("/connect");
});

test("settings lead to the screen", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("link", { name: "Connect another device" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Other devices" })).toBeVisible();
});
