import { expect, test } from "@playwright/test";

// A request that a test leaves open would ask every later page to allow it.
test.afterEach(async ({ request }) => {
  const pending = (await (await request.get("/api/remote/pairing")).json()) as { id: string }[];
  for (const entry of pending) await request.post(`/api/remote/pairing/${entry.id}/deny`, { data: {} });
});

// A phone reaches the demo as `tailscale serve` forwards it: with a proxy header.
const throughTailscale = { "x-forwarded-for": "100.64.0.2" };

test("a new phone shows a code, the computer allows it, and the phone opens the app", async ({ browser }) => {
  const phone = await browser.newPage({
    extraHTTPHeaders: throughTailscale,
    viewport: { width: 390, height: 844 },
  });
  const computer = await browser.newPage();
  let asked = 0;
  phone.on("request", (request) => {
    if (request.url().endsWith("/api/profiles/access")) asked += 1;
  });
  try {
    await phone.goto("/");
    await expect(phone.getByRole("heading", { name: "Connect this device" })).toBeVisible();
    const code = (await phone.getByTestId("pairing-code").textContent()) ?? "";
    expect(code).toMatch(/^[A-Z2-9]{4}$/);

    await computer.goto("/");
    const prompt = computer.getByRole("dialog", { name: "A new device wants to connect" });
    await expect(prompt).toBeVisible();
    // The person came to type, so the field has the focus, and not the button that refuses.
    await expect(prompt.getByLabel("Code")).toBeFocused();
    await computer.keyboard.type("zz zz");
    await expect(prompt.getByLabel("Code")).toHaveValue("ZZZZ");
    // One letter in the middle can change, and the box of the cursor shows where.
    await computer.keyboard.press("ArrowLeft");
    await computer.keyboard.press("ArrowLeft");
    await expect(prompt.locator(".remote-code-field__box").nth(2)).toHaveAttribute("data-next", "true");
    await computer.keyboard.type("q");
    await expect(prompt.getByLabel("Code")).toHaveValue("ZZQZ");
    // A press on a box marks its letter, a key replaces it, and a delete leaves room for a new one.
    const first = await prompt.locator(".remote-code-field__box").first().boundingBox();
    if (first === null) throw new Error("The box is not there.");
    await computer.mouse.click(first.x + 10, first.y + 10);
    await computer.keyboard.type("ab");
    await expect(prompt.getByLabel("Code")).toHaveValue("ABQZ");
    await computer.keyboard.press("Backspace");
    await expect(prompt.getByLabel("Code")).toHaveValue("ABZ");
    await computer.keyboard.type("c");
    await expect(prompt.getByLabel("Code")).toHaveValue("ABCZ");
    await prompt.getByRole("button", { name: "Allow", exact: true }).click();
    await expect(prompt.getByText("This code does not match")).toBeVisible();
    // The right code then takes the place of the wrong one, with nothing to delete first.
    await expect(prompt.getByLabel("Code")).toBeFocused();
    await computer.keyboard.type("qwert");
    await expect(prompt.getByLabel("Code")).toHaveValue("QWER");
    // The letter too many changed nothing, and the next shortcut works at once.
    await computer.keyboard.press("Control+A");
    await computer.keyboard.type("z");
    await expect(prompt.getByLabel("Code")).toHaveValue("Z");
    await prompt.getByLabel("Code").fill(` ${code.toLowerCase()} `);
    await prompt.getByRole("button", { name: "Allow", exact: true }).click();

    await expect(phone.getByRole("heading", { name: "My agents" })).toBeVisible();
    // This phone opens the local address, so its page keeps the words for the computer itself.
    await expect(phone.locator('.shell__connection[data-connected="true"]')).toBeAttached();
    // Its page asked who is there a few times, and not again after each refusal.
    expect(asked).toBeLessThan(20);
    await phone.reload();
    await expect(phone.getByRole("heading", { name: "My agents" })).toBeVisible();

    await computer.goto("/connect/devices");
    const item = computer.getByRole("listitem").filter({ hasText: "Linux, Chrome" }).last();
    await item.getByRole("button", { name: "Remove Linux, Chrome" }).click();
    await computer.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
    await expect(computer.getByText("The device was removed.")).toBeVisible();

    await expect(phone.getByRole("heading", { name: "Connect this device" })).toBeVisible();
    await expect(phone.getByText("This device was removed")).toBeVisible();
  } finally {
    await phone.close();
    await computer.close();
  }
});

test("a phone that the computer does not allow is told so", async ({ browser }) => {
  const phone = await browser.newPage({ extraHTTPHeaders: throughTailscale });
  const computer = await browser.newPage();
  try {
    await phone.goto("/");
    await expect(phone.getByTestId("pairing-code")).toBeVisible();
    await computer.goto("/");
    await computer.getByRole("button", { name: "Do not allow" }).click();
    await expect(phone.getByRole("heading", { name: "This device was not allowed" })).toBeVisible();
    await phone.getByRole("button", { name: "Get a new code" }).click();
    await expect(phone.getByTestId("pairing-code")).toBeVisible();
  } finally {
    await phone.close();
    await computer.close();
  }
});

test("a request that comes while the first list is on its way still shows", async ({ page, request }) => {
  const held = Promise.withResolvers<undefined>();
  let first = true;
  await page.route("**/api/remote/pairing", async (route) => {
    if (!first) return route.fallback();
    first = false;
    const old = await route.fetch();
    await held.promise;
    return route.fulfill({ response: old });
  });
  await page.goto("/");
  await expect(page.locator('.shell__connection[data-connected="true"]')).toBeAttached();
  await expect.poll(() => first).toBe(false);
  await request.post("/api/remote/pairing", { headers: throughTailscale, data: {} });
  const prompt = page.getByRole("dialog", { name: "A new device wants to connect" });
  await expect(prompt).toBeVisible();
  const answered = page.waitForResponse("**/api/remote/pairing");
  held.resolve(undefined);
  await answered;
  await page.waitForLoadState("networkidle");
  await expect(prompt).toBeVisible();
});
