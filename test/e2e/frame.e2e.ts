import { expect, test, type Locator, type Page } from "@playwright/test";

const laptop = { width: 1366, height: 640 };
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
const boxOf = async (locator: Locator): Promise<Box> => {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  if (box === null) throw new Error("The element has no box.");
  return box;
};
async function openAgent(page: Page, name = "Class helper"): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: new RegExp(`^(New messages )?${name}`) }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test.describe("on a laptop", () => {
  test.use({ viewport: laptop });

  test("the bar above and the help stay in sight on a long page, and the name leads home", async ({
    page,
  }) => {
    await page.goto("/kit");
    await expect(page.getByRole("main").getByRole("heading").nth(5)).toBeVisible();
    for (const end of [false, true]) {
      if (end)
        await page.evaluate(() => {
          scrollTo(0, document.documentElement.scrollHeight);
        });
      const logo = await boxOf(page.locator(".shell__brand"));
      expect(logo.y).toBeGreaterThanOrEqual(0);
      expect(logo.x).toBeLessThan(40);
      const settings = await boxOf(page.getByRole("link", { name: "Settings", exact: true }));
      expect(settings.y + settings.height).toBeLessThanOrEqual(laptop.height);
      expect(settings.y).toBeGreaterThan(laptop.height - 80);
      expect(settings.x).toBeGreaterThanOrEqual((laptop.width + 1080) / 2);
      expect(settings.x + settings.width).toBeGreaterThan(laptop.width - 60);
      const help = await boxOf(page.getByRole("link", { name: "Help", exact: true }));
      expect(help.x).toBeLessThan(40);
      expect(help.y + help.height).toBeLessThanOrEqual(laptop.height);
      expect(help.y).toBeGreaterThan(laptop.height - 80);
      // Beside the page, never over it.
      expect(help.x + help.width).toBeLessThanOrEqual((laptop.width - 1080) / 2);
    }
    await page.getByRole("link", { name: "Agent Hub", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("the home page stands in the middle, with the chat with no agent first", async ({ page }) => {
    await page.goto("/");
    const grid = page.locator(".agents-grid");
    await expect(grid.getByRole("button").first()).toHaveAccessibleName(/Chat with no agent/);
    await expect(grid.getByRole("button").last()).toHaveAccessibleName("Add a folder I already have");
    const box = await boxOf(grid);
    expect(Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2)).toBeLessThan(10);
    expect(Math.abs(box.y + box.height / 2 - laptop.height / 2)).toBeLessThan(40);
  });

  test("Settings stays marked on each page below it", async ({ page }) => {
    const entry = page.getByRole("navigation").getByRole("link", { name: /Settings$/ });
    for (const path of ["", "/backups", "/backups/restore", "/engines", "/computer"]) {
      await page.goto(`/settings${path}`);
      await expect(entry, path).toHaveAttribute("aria-current", "page");
    }
    await page.goto("/help/agent");
    await expect(entry).not.toHaveAttribute("aria-current", "page");
  });

  test("the first chat of an agent comes soon, and the list fills the window and fades", async ({ page }) => {
    await openAgent(page);
    await page.getByRole("tab", { name: "Files" }).click();
    const column = await boxOf(page.locator(".agent-page__side"));
    const first = await boxOf(page.locator(".chats-side .chats-list__row").first());
    expect(first.y - column.y).toBeLessThan(150);
    expect(column.y + column.height).toBe(laptop.height - 20);
    const rows = page.locator(".chats-side .chats-list__rows");
    await expect(rows).not.toHaveAttribute("data-more");
    await page.setViewportSize({ width: 1366, height: 380 });
    await expect(rows).toHaveAttribute("data-more");
    await rows.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(rows).not.toHaveAttribute("data-more");
  });

  test("the gear beside the name says what it is, and opens the settings", async ({ page }) => {
    await openAgent(page);
    const gear = page.getByRole("link", { name: "Agent settings" });
    await expect(gear).toHaveAttribute("title", "Agent settings");
    await gear.click();
    await expect(page.getByRole("heading", { name: "Agent settings" })).toBeVisible();
  });

  test("a button and a link that looks like one answer the mouse, also when they are chosen", async ({
    page,
  }) => {
    const places: readonly (readonly [string, Locator])[] = [
      ["/settings", page.locator('[data-area="backups"]')],
      ["/settings/computer", page.getByRole("button", { name: "Check for updates" })],
      ["/connect/devices", page.getByRole("link", { name: "Connect another device" })],
      ["/settings/look", page.locator(".ui-choice__item:has(:checked)").first()],
    ];
    for (const [path, item] of places) {
      await page.goto(path);
      await expect(item).toHaveCSS("background-image", "none");
      await item.hover();
      await expect(item).toHaveCSS("background-image", /gradient/);
      await page.mouse.move(0, 0);
    }
  });

  test("a button is as wide as its words", async ({ page }) => {
    await page.goto("/settings/computer");
    expect((await boxOf(page.getByRole("button", { name: "Check for updates" }))).width).toBeLessThan(240);
  });
});

for (const width of [390, 360])
  test(`an agent page starts with one line on a phone of ${String(width)} px`, async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width, height: 800 }, hasTouch: true, isMobile: true });
    await openAgent(page);
    await expect(page.locator(".shell__brand")).toBeHidden();
    const line = await boxOf(page.locator(".agent-page__who"));
    expect(line.y).toBeLessThanOrEqual(8);
    expect(line.height).toBeLessThanOrEqual(60);
    await expect(page.getByRole("link", { name: "Agent settings" })).toBeInViewport();
    await page.getByRole("link", { name: "My agents" }).first().click();
    await expect(page.locator(".shell__brand")).toBeVisible();
    await page.close();
  });

// The longest labels are in Spanish and Catalan.
for (const locale of ["es-ES", "ca-ES"])
  test(`each button label takes one line on a small phone (${locale})`, async ({ browser }) => {
    const page = await browser.newPage({
      viewport: { width: 360, height: 740 },
      hasTouch: true,
      isMobile: true,
      locale,
    });
    for (const path of [
      "/",
      "/settings",
      "/settings/backups",
      "/settings/profiles",
      "/settings/profiles/new",
      "/connect",
      "/help/backups",
      "/agents/add",
    ]) {
      await page.goto(path);
      await expect(page.getByRole("main").getByRole("heading").first()).toBeVisible();
      await expect(page.getByRole("main").locator("button, .ui-button").first()).toBeVisible();
      // Before the font of the app is there, a wider one stands in for it.
      await page.evaluate(() => document.fonts.ready);
      const long = await page
        .locator(".ui-button__text")
        .evaluateAll((labels) =>
          labels
            .filter(
              (label) =>
                label.getBoundingClientRect().height > 1.6 * parseFloat(getComputedStyle(label).lineHeight),
            )
            .map((label) => label.textContent),
        );
      expect(long, path).toEqual([]);
    }
    await page.close();
  });

test("a page that does not open has a way home on a phone, which has no bar there", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/agents/*", (route) => route.abort());
  for (const path of ["/chat", "/agents/some-agent"]) {
    await page.goto(path);
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await page.getByRole("link", { name: "My agents" }).click();
    await expect(page.locator(".agents-grid")).toBeVisible();
  }
});

test("the name of the app has room around its picture under the mouse", async ({ page }) => {
  for (const viewport of [laptop, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const veil = await boxOf(page.locator(".shell__brand"));
    const picture = await boxOf(page.locator(".shell__brand img"));
    for (const room of [
      picture.x - veil.x,
      picture.y - veil.y,
      veil.y + veil.height - picture.y - picture.height,
    ])
      expect(room).toBe(6);
  }
});

test("a conversation takes the whole width of a large window", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: /Class helper/ }).click();
  await page.getByRole("tab", { name: "Chat" }).click();
  await page.getByRole("link", { name: /^A Roman adventure/ }).click();
  await expect(page.getByText("25 minutes")).toBeVisible();
  const room = await boxOf(page.locator(".chats-room"));
  expect(room.width).toBeGreaterThan(1550);
  expect((await boxOf(page.locator(".chats-answer").first())).width).toBeGreaterThan(1450);
});

test("the settings stay in sight on a phone with many agents", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.goto("/");
  await expect(page.locator(".agents-grid")).toBeVisible();
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toBeInViewport({ ratio: 1 });
});

test("the help and the settings stand beside the page in Catalan too", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL: baseURL ?? "", locale: "ca-ES", viewport: laptop });
  await page.goto("/settings");
  const list = await boxOf(page.locator(".ui-rows"));
  const settings = await boxOf(page.locator(".shell__nav-right .shell__nav-item"));
  expect(settings.x).toBeGreaterThanOrEqual(list.x + list.width);
  await page.close();
});
