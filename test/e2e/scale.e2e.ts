import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { changeSetup, endSetup, startSetup } from "./setup-demo.ts";

const laptop = { width: 1366, height: 640 };
const css = (locator: Locator, name: string): Promise<string> =>
  locator.evaluate((element, property) => getComputedStyle(element).getPropertyValue(property), name);
const heightOf = async (locator: Locator): Promise<number> => {
  await expect(locator).toBeVisible();
  return (await locator.boundingBox())?.height ?? 0;
};
async function openChat(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: /^(New messages )?Class helper/ }).click();
  await page.getByRole("tab", { name: "Chat" }).click();
  await page.getByRole("link", { name: /^A Roman adventure/ }).click();
  await expect(page.getByText("25 minutes")).toBeVisible();
}
const wider = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test.describe("on a laptop with a mouse", () => {
  test.use({ viewport: laptop });

  test("the sizes are compact, and the text of a chat stays large", async ({ page }) => {
    await openChat(page);
    expect(await heightOf(page.getByRole("button", { name: "New chat" }))).toBe(36);
    expect(await css(page.getByText("25 minutes"), "font-size")).toBe("16px");
    await expect(page.getByRole("tab", { name: "Chat" })).toHaveCSS("font-size", "15px");
  });

  test("a chat fills the window, so the page has nothing to scroll", async ({ page }) => {
    await openChat(page);
    const send = await page.getByRole("button", { name: "Send" }).boundingBox();
    expect((send?.y ?? 0) + (send?.height ?? 0)).toBeLessThan(laptop.height);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(laptop.height);
    // At least 13 lines of 16 px text. The bar above took the fourteenth.
    const lines = await page
      .locator(".chats-scroll__area")
      .evaluate((area) => area.clientHeight / (16 * 1.6));
    expect(lines).toBeGreaterThanOrEqual(13);
  });

  test("the first-run setup stays large", async ({ page }) => {
    await page.goto("/");
    await startSetup(page);
    try {
      await changeSetup(page, { do: "settle", part: "ai", as: "done" });
      await page.goto("/setup");
      await expect(page.locator(".shell--focus")).toHaveCSS("font-size", "16px");
      await expect(page.locator(".shell--focus .ui-button--md").first()).toHaveCSS("min-height", "48px");
    } finally {
      await endSetup(page);
    }
  });

  test("a panel has the sizes of the page around it", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /^(New messages )?Gym routines/ }).click();
    const button = page.locator("iframe").contentFrame().getByRole("button", { name: "Plan my next week" });
    await expect(button).toHaveCSS("min-height", "36px");
    await expect(button).toHaveCSS("font-size", "15px");
    // A narrow window goes back to the large sizes, and the panel with it.
    await page.setViewportSize({ width: 800, height: 640 });
    await expect(
      page.locator("iframe").last().contentFrame().getByRole("button", { name: "Plan my next week" }),
    ).toHaveCSS("min-height", "48px");
  });
});

for (const [name, size] of [
  ["a phone", { width: 390, height: 844 }],
  ["a touch tablet", { width: 1180, height: 820 }],
] as const)
  test(`${name} keeps the large sizes`, async ({ browser }) => {
    const page = await touchPage(browser, size);
    await page.goto("/settings/backups");
    expect(await heightOf(page.locator(".ui-button--md").first())).toBe(48);
    await expect(page.locator("body")).toHaveCSS("font-size", "16px");
    await page.close();
  });

test("in a low window, the chats of an agent stay in reach", async ({ browser }) => {
  const page = await touchPage(browser, { width: 932, height: 430 });
  await openChat(page);
  const list = page.locator(".chats-side .chats-list__rows");
  // Two rows and a half of 60 px, and a chat keeps its room: the page scrolls.
  expect(await heightOf(list)).toBeGreaterThanOrEqual(150);
  expect(await heightOf(page.locator(".chats-room"))).toBeGreaterThanOrEqual(420);
  await page.getByRole("tab", { name: "Files" }).click();
  expect(await heightOf(list)).toBeGreaterThanOrEqual(150);
  await page.close();
});

// A zoom of 150% and 200% on the laptop: the page has that much less room.
for (const [zoom, viewport] of [
  ["150%", { width: 911, height: 427 }],
  ["200%", { width: 683, height: 320 }],
] as const)
  test(`no page scrolls sideways at a zoom of ${zoom}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const path of ["/", "/settings", "/settings/backups", "/help", "/connect", "/agents/new"]) {
      await page.goto(path);
      await expect(page.getByRole("main").getByRole("heading").first()).toBeVisible();
      expect(await wider(page), path).toBeLessThanOrEqual(0);
    }
    await openChat(page);
    await expect(page.getByRole("textbox", { name: "Write to your agent" })).toBeInViewport();
    expect(await wider(page)).toBeLessThanOrEqual(0);
  });

const touchPage = (browser: Browser, viewport: { width: number; height: number }): Promise<Page> =>
  browser.newPage({ viewport, hasTouch: true, isMobile: true });

test("the larger text of the browser makes the text of the app larger", async ({ playwright, baseURL }) => {
  const { executablePath } = test.info().project.use.launchOptions ?? {};
  const browser = await playwright.chromium.launch({
    args: [
      // Playwright tells the browser about its mouse in the same setting, so say it again.
      "--blink-settings=defaultFontSize=24,primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4",
    ],
    ...(executablePath === undefined ? {} : { executablePath }),
  });
  try {
    const page = await browser.newPage({ viewport: laptop, locale: "ca-ES", baseURL: baseURL ?? "" });
    for (const path of ["/", "/settings", "/settings/backups", "/help", "/connect"]) {
      await page.goto(path);
      // The home page has no title in sight.
      await expect(page.getByRole("main").getByRole("heading").first()).toBeVisible();
      if (path !== "/") await expect(page.locator(".page__title").first()).toHaveCSS("font-size", "33px");
      expect(await wider(page), path).toBeLessThanOrEqual(0);
    }
  } finally {
    await browser.close();
  }
});
