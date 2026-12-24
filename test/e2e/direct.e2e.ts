import { expect, test, type Locator, type Page } from "@playwright/test";

const box = (page: Page): Locator => page.getByRole("textbox", { name: "Ask anything" });

async function ask(page: Page, text: string): Promise<void> {
  await page.goto("/chat");
  await page.getByRole("button", { name: "New chat" }).click();
  await box(page).fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
}
async function remove(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/chat$/);
}

test("the person asks the AI with no agent, and the chat stays in its own list", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Chat with no agent/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Chat" })).toBeVisible();
  await expect(page.getByText("This chat uses none of your agents.")).toBeVisible();
  await ask(page, "Why is the sky blue");
  await expect(page.getByText("Done. I made a short exercise")).toBeVisible();
  // White words need the colour of the bubble behind them.
  const bubble = page.locator(".chats-said").getByText("Why is the sky blue");
  expect(
    await bubble.evaluate((element) => {
      let at: Element | null = element;
      while (at !== null && getComputedStyle(at).backgroundColor === "rgba(0, 0, 0, 0)")
        at = at.parentElement;
      return at?.closest(".chats-said") !== null;
    }),
  ).toBe(true);
  await page.reload();
  const row = page.getByRole("link", { name: /^Why is the sky blue/ });
  await expect(row).toHaveAttribute("aria-current", "page");
  await remove(page);
  await expect(row).toHaveCount(0);
});

test("a new chat leads to the agents", async ({ page }) => {
  await page.goto("/chat");
  await page.getByRole("link", { name: "Go to my agents" }).click();
  await expect(page.getByRole("heading", { name: "My agents" })).toBeVisible();
});

test("a card names the AI, and the settings of the chat take back what was allowed for good", async ({
  page,
}) => {
  await ask(page, "approval");
  await expect(page.getByRole("heading", { name: /^The AI wants to/ })).toBeVisible();
  await page.getByRole("button", { name: "Do not ask again" }).click();
  await page.getByRole("link", { name: "Chat settings" }).click();
  await page.getByRole("button", { name: "Ask me again" }).click();
  await expect(page.getByText("Nothing yet")).toBeVisible();
  await page.goBack();
  await remove(page);
});

test("an attached file opens and leads back to the chat", async ({ page }) => {
  await page.goto("/chat/new");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "knots.txt", mimeType: "text/plain", buffer: Buffer.from("red and blue") });
  await expect(page.getByRole("button", { name: /^Remove knots/ })).toBeVisible();
  await box(page).fill("Read this");
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByRole("link", { name: /^Open knots/ }).click();
  await expect(page.getByText("red and blue")).toBeVisible();
  await page.getByRole("link", { name: "Chats" }).click();
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
  await remove(page);
});

for (const language of ["en-US", "es-ES", "ca-ES"])
  test(`the bar above fits on the narrowest phone in ${language}`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({
      ...(baseURL === undefined ? {} : { baseURL }),
      locale: language,
      viewport: { width: 360, height: 740 },
    });
    // With no answer from the computer, the state of the connection stands in the bar too.
    await page.routeWebSocket("**/api/events", (socket) => socket.close());
    await page.clock.install();
    await page.goto("/");
    await expect(page.locator(".agents-grid")).toBeVisible();
    await page.clock.fastForward(7000);
    await expect(page.locator(".shell__connection-words")).toBeAttached();
    const links = page.locator(".shell__brand, .shell__nav-item");
    await expect(links).toHaveCount(3);
    for (const link of await links.all())
      expect(await link.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.close();
  });
