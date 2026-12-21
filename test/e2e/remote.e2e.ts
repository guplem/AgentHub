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
  try {
    await phone.goto("/");
    await expect(phone.getByRole("heading", { name: "Connect this device" })).toBeVisible();
    const code = (await phone.getByTestId("pairing-code").textContent()) ?? "";
    expect(code).toMatch(/^[A-Z2-9]{4}$/);

    await computer.goto("/");
    const prompt = computer.getByRole("dialog", { name: "A new device wants to connect" });
    await expect(prompt).toBeVisible();
    await prompt.getByLabel("Code").fill("ZZZZ");
    await prompt.getByRole("button", { name: "Allow", exact: true }).click();
    await expect(prompt.getByText("This code does not match")).toBeVisible();
    await prompt.getByLabel("Code").fill(code.toLowerCase());
    await prompt.getByRole("button", { name: "Allow", exact: true }).click();

    await expect(phone.getByRole("heading", { name: "My agents" })).toBeVisible();
    await expect(phone.getByRole("status").getByText("Connected to your computer")).toBeVisible();
    await phone.reload();
    await expect(phone.getByRole("heading", { name: "My agents" })).toBeVisible();

    await computer.goto("/settings");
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
