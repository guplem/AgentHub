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
  await expect(page.getByText("Sign out there.")).toBeVisible();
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

test("on a laptop, the code to scan is in sight beside its steps", async ({ page, request }) => {
  await request.post("/api/remote/fake", { data: { stage: "ready" } });
  await page.setViewportSize({ width: 1366, height: 640 });
  await page.goto("/connect");
  const code = page.getByRole("img", { name: "QR code of the address" });
  await expect(code).toBeInViewport({ ratio: 1 });
  const steps = await page.locator(".remote-steps").first().boundingBox();
  const box = await code.boundingBox();
  expect(box?.width).toBe(220);
  expect(box?.x ?? 0).toBeGreaterThan((steps?.x ?? 0) + 200);
});

for (const [stage, action] of [
  ["missing", "Open the download page"],
  ["stopped", "I opened it"],
  ["needs_login", "Sign in"],
  ["no_https", "Open the page"],
] as const)
  test(`on a small phone, the action of the step "${stage}" is above the tab bar`, async ({
    page,
    request,
  }) => {
    await request.post("/api/remote/fake", { data: { stage } });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/connect");
    const button = page.getByRole("main").locator(".ui-button--primary", { hasText: action });
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    const bar = await page.getByRole("navigation").boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThan(bar?.y ?? 0);
  });

test("settings lead to the screen", async ({ page }) => {
  await page.goto("/settings");
  await page.locator('[data-area="devices"]').click();
  await expect(page.getByRole("heading", { level: 1, name: "Other devices" })).toBeVisible();
});
