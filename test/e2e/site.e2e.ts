import { expect, test, type Browser, type Page } from "@playwright/test";
import { languages, type Language } from "../../src/web/app/i18n/define.ts";
import { texts } from "../../site/texts/index.ts";
import { sitePort } from "./site-port.ts";

// The public website, served under a path as GitHub Pages does.
const root = `http://127.0.0.1:${String(sitePort)}`;
const site = `${root}/AgentHub/`;

const windows = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";
const mac =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
const phone = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36";
const devices = {
  // As narrow as a small phone, and as a computer at 400% zoom. In the dark theme.
  phone: {
    viewport: { width: 320, height: 720 },
    userAgent: phone,
    hasTouch: true,
    colorScheme: "dark" as const,
  },
  computer: { viewport: { width: 1280, height: 800 }, userAgent: windows },
};

// Opens a page that tells of every problem: an error, a refused request, a request to another site.
async function open(
  browser: Browser,
  address: string,
  options: Parameters<Browser["newPage"]>[0],
): Promise<{ readonly page: Page; readonly problems: string[] }> {
  const page = await browser.newPage(options);
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("request", (request) => request.url().startsWith(root) || problems.push(request.url()));
  page.on("response", (response) => response.status() >= 400 && problems.push(response.url()));
  await page.goto(address);
  return { page, problems };
}

for (const language of languages)
  for (const [device, options] of Object.entries(devices))
    test(`the site opens in "${language}" on a ${device}`, async ({ browser }) => {
      const { page, problems } = await open(browser, `${site}${language}/`, options);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(texts[language].heroTitle);
      await expect(page.locator("html")).toHaveAttribute("lang", language);
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
      await expect(page.getByRole("contentinfo")).toBeInViewport();
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(extra).toBeLessThanOrEqual(0);
      expect(problems).toEqual([]);
      await page.close();
    });

const firstVisits: readonly (readonly [string, Language])[] = [
  ["es-MX", "es"],
  ["ca-ES", "ca"],
  ["de-DE", "en"],
];
for (const [locale, language] of firstVisits)
  test(`a first visit from a browser in ${locale} opens "${language}"`, async ({ browser }) => {
    const { page, problems } = await open(browser, site, { locale });
    await page.waitForURL(`**/${language}/`);
    expect(problems).toEqual([]);
    await page.close();
  });

test("the language switch leads to the same page in another language, and stays there", async ({ page }) => {
  await page.goto(`${site}en/`);
  await page.getByRole("link", { name: "Català" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(texts.ca.heroTitle);
});

test("a visitor picks an example, with the mouse and with the keys", async ({ page }) => {
  await page.goto(`${site}en/`);
  await expect(page.locator("#example-teacher")).toBeVisible();
  await page.getByRole("tab", { name: texts.en.invoicesTab }).click();
  await expect(page.locator("#example-invoices")).toBeVisible();
  await expect(page.locator("#example-teacher")).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#example-assistant")).toBeVisible();
});

for (const language of languages)
  test(`every tab of the examples in "${language}" shows its whole name at any width`, async ({ page }) => {
    await page.goto(`${site}${language}/`);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    for (const width of [320, 390, 480, 640, 768, 860, 900, 1100]) {
      await page.setViewportSize({ width, height: 800 });
      const cut = await page
        .locator(".tab")
        .evaluateAll((tabs) => tabs.filter((tab) => tab.scrollWidth > tab.clientWidth).map((tab) => tab.id));
      expect({ width, cut }).toEqual({ width, cut: [] });
    }
  });

test("a computer with Windows gets its line, and copies it", async ({ browser }) => {
  const { page } = await open(browser, `${site}en/`, {
    ...devices.computer,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const steps = page.locator("#windows");
  await expect(steps).toBeVisible();
  await expect(page.locator("#linux")).toBeHidden();
  await steps.getByRole("button", { name: texts.en.copyLine }).click();
  await expect(steps.getByRole("button", { name: texts.en.copied })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    /^irm https:.*install\.ps1 \| iex$/,
  );
  await page.close();
});

for (const language of languages)
  test(`a Mac gets its line in "${language}", reads that it is in testing, and copies it`, async ({
    browser,
  }) => {
    const { page } = await open(browser, `${site}${language}/`, {
      viewport: { width: 1280, height: 800 },
      userAgent: mac,
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const steps = page.locator("#mac");
    await expect(steps).toBeVisible();
    await expect(page.locator("#windows")).toBeHidden();
    await expect(steps.getByRole("heading", { name: texts[language].macTitle })).toBeVisible();
    await steps.getByRole("button", { name: texts[language].copyLine }).click();
    await expect(steps.getByRole("button", { name: texts[language].copied })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
      /^curl -fsSL https:.*\/install\.sh \| sh$/,
    );
    await page.close();
  });

test("a phone gets no line, but a way to send the page", async ({ browser }) => {
  const { page } = await open(browser, `${site}en/`, {
    ...devices.phone,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await expect(page.getByRole("heading", { name: texts.en.phoneHereTitle })).toBeVisible();
  for (const line of await page.locator("[data-line]").all()) await expect(line).toBeHidden();
  await page.getByRole("button", { name: texts.en.copyLink }).click();
  await expect(page.getByRole("button", { name: texts.en.linkCopied })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(site);
  await page.close();
});

test("the question of the app can be tried", async ({ page }) => {
  await page.goto(`${site}en/`);
  await page.getByRole("button", { name: texts.en.askYes, exact: true }).click();
  await expect(page.getByText(texts.en.askYesDone)).toBeVisible();
  await page.getByRole("button", { name: texts.en.askAgain }).click();
  await expect(page.getByRole("button", { name: texts.en.askNo })).toBeVisible();
});

test("the first scene plays to its end, and plays again", async ({ page }) => {
  await page.goto(`${site}en/`);
  await page.getByRole("button", { name: texts.en.scenePause }).click();
  await expect(page.locator(".scene__paper")).toHaveCSS("opacity", "1");
  await page.getByRole("button", { name: texts.en.sceneAgain }).click();
  await expect(page.getByRole("button", { name: texts.en.scenePause })).toBeVisible();
  await expect(page.locator(".scene .file")).toHaveCSS("opacity", "1", { timeout: 15_000 });
});

for (const language of languages)
  test(`the control of the first scene in "${language}" stays clear of the paper sheet`, async ({ page }) => {
    await page.goto(`${site}${language}/`);
    await page.getByRole("button", { name: texts[language].scenePause }).click();
    const control = page.getByRole("button", { name: texts[language].sceneAgain });
    const sheet = page.locator(".scene__paper");
    // The sheet rises into its place: measure it once it rests.
    await expect(sheet).toHaveCSS("transform", /^matrix\(0\.99\d*, -0\.06\d*, 0\.06\d*, 0\.99\d*, 0, 0\)$/);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    for (const width of [320, 360, 390, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const paper = (await sheet.boundingBox())!;
      const button = (await control.boundingBox())!;
      expect({ width, clear: button.y >= paper.y + paper.height }).toEqual({ width, clear: true });
      expect(button.height).toBeGreaterThanOrEqual(44);
      // The file that the agent made shows whole in the drawn phone.
      const cut = await page
        .locator(".handset__screen")
        .evaluate((element) => element.scrollHeight - element.clientHeight);
      expect({ width, cut }).toEqual({ width, cut: 0 });
      // Nothing of the next part of the page covers the control.
      const next = (await page.locator(".hero + *").boundingBox())!;
      expect({ width, inside: button.y + button.height <= next.y }).toEqual({ width, inside: true });
    }
  });

test("the drawing of an agent lights each part of the list, and its folder is one clean shape", async ({
  page,
}) => {
  await page.goto(`${site}en/`);
  const named = (name: string): Promise<(string | null)[]> =>
    page
      .locator(`[data-${name}]`)
      .evaluateAll((all, key) => all.map((one) => one.getAttribute(key)), `data-${name}`);
  expect(await named("part")).toEqual(["brain", "memory", "skills", "results"]);
  expect(await named("drawn")).toEqual(await named("part"));
  // The back of the folder ends behind the front, so no line of it shows around the lower corners.
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const [back, front] = await Promise.all(
      [".anatomy__back", ".anatomy__front"].map(async (part) => (await page.locator(part).boundingBox())!),
    );
    const above = front!.y + front!.height - (back!.y + back!.height);
    expect({ width, clear: above > 26, joined: back!.y + back!.height > front!.y + 22 }).toEqual({
      width,
      clear: true,
      joined: true,
    });
  }
});

test("a paper that steps back in the drawing of an agent stays solid", async ({ page }) => {
  await page.goto(`${site}en/`);
  await page.locator('[data-part="brain"]').hover();
  const papers = page.locator(".slip.is-dim");
  await expect(papers).toHaveCount(3);
  const seen = await papers.evaluateAll(async (all) => {
    await Promise.all(
      all.flatMap((one) => one.getAnimations({ subtree: true }).map((move) => move.finished)),
    );
    const page = getComputedStyle(document.body).backgroundColor;
    return all.map((one) => {
      const veil = getComputedStyle(one, "::after");
      return [getComputedStyle(one).opacity, veil.opacity, veil.backgroundColor === page];
    });
  });
  // The folder must not show through: a veil inside the paper calms it, not its own opacity.
  expect(seen).toEqual(Array.from({ length: 3 }, () => ["1", "0.5", true]));
});

for (const [name, options] of Object.entries({
  "with no script": { javaScriptEnabled: false },
  "with reduced motion": { reducedMotion: "reduce" as const },
}))
  test(`the page is whole and still ${name}`, async ({ browser }) => {
    const { page } = await open(browser, `${site}en/`, { ...devices.computer, ...options });
    await expect(page.locator(".scene__paper")).toHaveCSS("opacity", "1");
    await expect(page.locator(".scene .bubble").last()).toHaveCSS("opacity", "1");
    await expect(page.locator(".away__notice")).toHaveCSS("opacity", "1");
    await expect(page.locator("#windows code").first()).toBeVisible();
    await expect(page.getByRole("button", { name: texts.en.scenePause })).toBeHidden();
    if (!("javaScriptEnabled" in options)) return page.close();
    await expect(page.locator("#example-invoices")).toBeVisible();
    await expect(page.locator("#linux code").first()).toBeVisible();
    // A button that needs the script does not show.
    for (const button of await page.getByRole("button").all()) await expect(button).toBeHidden();
    await page.close();
  });

test("the page is whole when its script does not arrive", async ({ page }) => {
  await page.route("**/assets/site-*.js", (route) => route.abort());
  await page.goto(`${site}en/`);
  const tops = await page
    .locator(".folder")
    .evaluateAll((all) => all.map((each) => each.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(6);
  await expect(page.locator("#linux code").first()).toBeVisible();
});

test("a browser that refuses the clipboard gets the line selected", async ({ browser }) => {
  const { page } = await open(browser, "about:blank", devices.computer);
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await page.goto(`${site}en/`);
  await page.locator("#windows").getByRole("button", { name: texts.en.copyLine }).click();
  await expect(page.getByRole("button", { name: texts.en.copyFailed })).toBeVisible();
  expect(await page.evaluate(() => getSelection()?.toString())).toContain("install.ps1 | iex");
  await page.close();
});

test("a Mac that refuses the clipboard reads the name of its own key", async ({ browser }) => {
  const { page } = await open(browser, "about:blank", { ...devices.computer, userAgent: mac });
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await page.goto(`${site}en/`);
  await page.locator("#mac").getByRole("button", { name: texts.en.copyLine }).click();
  await expect(page.getByRole("button", { name: texts.en.copyFailedMac })).toBeVisible();
  await page.close();
});

test("an unknown address leads back", async ({ page }) => {
  const answer = await page.goto(`${site}nowhere/at/all`);
  expect(answer?.status()).toBe(404);
  await expect(page.getByText(texts.es.lostTitle)).toBeVisible();
});
