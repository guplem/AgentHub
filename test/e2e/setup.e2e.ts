import { expect, test, type Page } from "@playwright/test";
import { pickEngine } from "./engines-demo.ts";
import { changeSetup, endSetup, startSetup } from "./setup-demo.ts";

const title = (page: Page, name: string): Promise<void> =>
  expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
const press = (page: Page, name: string): Promise<void> =>
  page.getByRole("button", { name, exact: true }).click();
const fake = (page: Page, stage: string): Promise<unknown> =>
  page.request.post("/api/remote/fake", { data: { stage } });

test.beforeEach(async ({ page }) => {
  await page.goto("/help");
  await startSetup(page);
});
test.afterEach(async ({ page }) => {
  await endSetup(page);
});

test("a person goes from the install to the first chat", async ({ page }) => {
  await page.goto("/");
  await title(page, "Choose your AI");
  await expect(page.getByRole("navigation", { name: "Main menu" })).toHaveCount(0);

  await pickEngine(page, "claude-code");
  await press(page, "Install");
  await press(page, "Sign in");
  await page.getByRole("button", { name: "I pay for Claude: Pro or Max" }).click();
  await page.getByLabel("Code from the sign-in page").fill("abc123");
  await press(page, "Send");
  await press(page, "Check");
  await press(page, "Use for my agents");

  await title(page, "Your first agent");
  await press(page, "Add one more");
  await page.getByRole("button", { name: "Create a new one" }).click();
  await page.getByRole("button", { name: "Knot bracelets" }).click();
  await page.getByLabel("Name").fill("Setup bracelets");
  await press(page, "Next");
  await press(page, "Next");
  await press(page, "Create the agent");
  await expect(page.getByText("Setup bracelets is here")).toBeVisible();
  await press(page, "Continue");

  await title(page, "Use it on other devices");
  await press(page, "Set up my phone");
  await expect(page.getByRole("heading", { name: "Install Tailscale" })).toBeVisible();
  await fake(page, "needs_login");
  await expect(page.getByRole("heading", { name: "Sign in to Tailscale" })).toBeVisible();
  await fake(page, "ready");
  await expect(page.getByRole("img", { name: "QR code of the address" })).toBeVisible();
  await press(page, "It opens on my phone");

  await title(page, "Backups keep your agents safe");
  await page.request.post("/api/backups/demo", { data: { scene: "real" } });
  await expect(
    page.getByText("From now on, Agent Hub makes the backups by itself.", { exact: false }),
  ).toBeVisible();
  await press(page, "Continue");

  await title(page, "This computer");
  await expect(page.getByRole("switch", { name: "Start with the computer" })).toBeVisible();
  await press(page, "Continue");

  await title(page, "You are ready");
  await expect(page.getByText("Say hello to Setup bracelets", { exact: false })).toBeVisible();
  await press(page, "Start my first chat");
  await expect(page).toHaveURL(/\/chat\/new$/);
  await expect(page.getByRole("textbox").last()).toHaveValue(/knot bracelet patterns/);

  // It is finished: the first page opens the agents now.
  await page.goto("/");
  await title(page, "My agents");
});

test("what is left for later shows on the map, and another visit goes on at the same place", async ({
  page,
  browser,
}) => {
  await changeSetup(page, { do: "settle", part: "ai", as: "done" });
  await changeSetup(page, { do: "settle", part: "agent", as: "done" });
  await page.goto("/setup");
  await press(page, "Skip this part for now");
  await title(page, "Backups keep your agents safe");
  const map = page.getByRole("navigation", { name: "Parts of the setup" });
  await expect(map.getByRole("button", { name: /Other devices: For later/ })).toBeVisible();

  const other = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await other.goto(new URL("/", page.url()).toString());
  await title(other, "Backups keep your agents safe");
  await press(other, "Leave and finish later");
  await title(other, "My agents");
  await other.close();

  await map.getByRole("button", { name: /Other devices/ }).click();
  await title(page, "Use it on other devices");
});

test("a failed install says what to do, and the retry goes on", async ({ page }) => {
  await page.request.post("/api/engines/pi/fake-reset", {
    data: { installed: false, loggedIn: false, installFails: true },
  });
  await page.goto("/setup");
  await pickEngine(page, "pi");
  await press(page, "Install");
  await expect(page.getByRole("alert")).toContainText("could not reach the internet");
  // The words of the program wait behind one line.
  await expect(page.getByText("Could not resolve host")).toBeHidden();
  await page.getByText("What the program said").click();
  await expect(page.getByText("Could not resolve host")).toBeVisible();
  await press(page, "Try again");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await press(page, "Choose another AI");
  await expect(page.locator(".engine-card")).toHaveCount(4);
});

test("one progress shows the part and the step in it", async ({ page }) => {
  await page.goto("/setup");
  await expect(page.getByText("Part 1 of 5", { exact: true })).toBeVisible();
  await pickEngine(page, "pi");
  await expect(page.getByText("Part 1 of 5 · Step 1 of 3")).toBeVisible();
  await expect(page.locator(".ui-steps")).toHaveCount(0);
  await press(page, "Choose another AI");
  await expect(page.getByText("Part 1 of 5", { exact: true })).toBeVisible();
});

test("on a phone the ideas wait behind one line, only where they help", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/setup");
  const idea = page.getByText("prepares lessons", { exact: false });
  await expect(page.getByRole("button", { name: "See ideas for agents" })).toBeVisible();
  await expect(idea).toBeHidden();
  await press(page, "See ideas for agents");
  await expect(idea).toBeVisible();
  // The steps of an AI, and the parts after the first agent, have no ideas.
  await pickEngine(page, "pi");
  await expect(idea).toBeHidden();
  await changeSetup(page, { do: "settle", part: "ai", as: "done" });
  await changeSetup(page, { do: "settle", part: "agent", as: "done" });
  await page.goto("/setup");
  await title(page, "Use it on other devices");
  await expect(page.getByRole("button", { name: "See ideas for agents" })).toBeHidden();
});

test("a finished backup leads with the way on, and more places wait behind a button", async ({ page }) => {
  await changeSetup(page, { do: "open", part: "backups" });
  await page.request.post("/api/backups/demo", { data: { scene: "real" } });
  await page.goto("/setup");
  await expect(page.getByRole("button", { name: "Continue" })).toBeInViewport();
  await expect(page.getByText("Also keep a copy on the internet")).toHaveCount(0);
  await press(page, "Add another place");
  await expect(page.getByText("Also keep a copy on the internet")).toBeVisible();
});

test("settings run the setup again", async ({ page }) => {
  await endSetup(page);
  await page.goto("/settings");
  await press(page, "Run the setup again");
  await title(page, "Choose your AI");
});

test("a person changes the AI although one is ready", async ({ page }) => {
  await page.request.post("/api/engines/codex/fake-reset", { data: { installed: true, loggedIn: true } });
  await page.request.put("/api/engines/default", { data: { engine: "codex" } });
  await page.goto("/setup");
  await expect(page.getByText("ChatGPT is ready")).toBeVisible();
  await press(page, "Choose another AI");
  await pickEngine(page, "antigravity");
  await expect(page.getByRole("heading", { name: "Install Antigravity" })).toBeVisible();
  await press(page, "Choose another AI");
  await expect(page.locator(".engine-card")).toHaveCount(4);
});

test("a step on the phone does not close what the person fills in on the computer", async ({ page }) => {
  await changeSetup(page, { do: "settle", part: "ai", as: "done" });
  await page.goto("/setup");
  await press(page, "Add one more");
  await page.getByRole("button", { name: "Create a new one" }).click();
  await page.getByLabel("Name").fill("Half written");
  await changeSetup(page, { do: "settle", part: "phone", as: "skipped" });
  await expect(page.getByRole("button", { name: /Other devices: For later/ })).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("Half written");
});

test("the setup opens although the first questions to the computer failed", async ({ page }) => {
  let failed = 0;
  await page.route(
    "**/api/setup",
    (route) => {
      failed += 1;
      return route.abort();
    },
    // More than the changes of the connection, so the page must ask again by itself.
    { times: 3 },
  );
  await page.goto("/");
  await title(page, "Choose your AI");
  expect(failed).toBe(3);
});
