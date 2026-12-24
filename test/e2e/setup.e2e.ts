import { expect, test, type Page } from "@playwright/test";
import { pickEngine, ready, setEngine } from "./engines-demo.ts";
import { changeSetup, endSetup, startSetup } from "./setup-demo.ts";

const title = (page: Page, name: string): Promise<void> =>
  expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
const press = (page: Page, name: string): Promise<void> =>
  page.getByRole("button", { name, exact: true }).click();
const agentId = async (page: Page, name: string): Promise<string> => {
  const list = (await (await page.request.get("/api/agents")).json()) as {
    agent: { id: string; name: string };
  }[];
  return list.find((entry) => entry.agent.name === name)?.agent.id ?? "";
};
const fake = (page: Page, stage: string): Promise<unknown> =>
  page.request.post("/api/remote/fake", { data: { stage } });

test.beforeEach(async ({ page }) => {
  await page.goto("/help");
  await startSetup(page);
});
test.afterEach(async ({ page }) => {
  await endSetup(page);
});

test("a slow computer says what Agent Hub looks for", async ({ page }) => {
  await page.route("**/api/engines", async (route) => {
    await new Promise((done) => setTimeout(done, 1_500));
    await route.continue();
  });
  await page.goto("/setup");
  await expect(page.getByText("Looking for the AIs on your computer…")).toBeVisible();
  await title(page, "Which AI do you use already?");
  await expect(page.getByText("Looking for the AIs on your computer…")).toHaveCount(0);
});

test("a button shows its work inside it, and a second press sends nothing", async ({ page }) => {
  await startSetup(page, true);
  let sent = 0;
  await page.route("**/api/setup", async (route) => {
    if (route.request().method() === "POST") {
      sent += 1;
      await new Promise((done) => setTimeout(done, 1_500));
    }
    await route.continue();
  });
  await page.goto("/setup");
  const start = page.getByRole("button", { name: "Start", exact: true });
  await start.click();
  await expect(start.locator(".ui-spinner")).toBeVisible();
  await expect(start).toBeFocused();
  // Playwright waits for a button that says it takes no press; a person does not.
  await start.click({ force: true });
  await title(page, "Which AI do you use already?");
  expect(sent).toBe(1);
});

test("Try again shows that it tries, also when the answer is quick and bad", async ({ page }) => {
  await page.route("**/api/engines", (route) => route.abort());
  await page.goto("/setup");
  const again = page.getByRole("button", { name: "Try again" });
  await again.click();
  await expect(again).toHaveAttribute("aria-busy", "true");
  await expect(again).not.toHaveAttribute("aria-busy");
  await page.unroute("**/api/engines");
  await again.click();
  await title(page, "Which AI do you use already?");
});

test("a person goes from the install to the first chat", async ({ page }) => {
  await startSetup(page, true);
  await page.goto("/");
  await title(page, "Let's create your first helper");
  await expect(page.getByRole("img", { name: /^An example: a teacher/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main menu" })).toHaveCount(0);
  await press(page, "Start");

  // Nothing is ready: the ones that people know, and a way for a person who has none.
  await title(page, "Which AI do you use already?");
  await expect(page.locator(".engine-card:visible")).toHaveText([
    /^Claude/,
    /^ChatGPT/,
    /^None yet.*Antigravity/,
  ]);
  await pickEngine(page, "claude-code");
  await press(page, "Install");
  await press(page, "Sign in");
  await page.getByRole("button", { name: "I already pay for Claude: Pro or Max" }).click();
  await press(page, "I have the code");
  await page.getByLabel("Code from the sign-in page").fill("abc123");
  await press(page, "Send");
  // It checks by itself.
  await title(page, "Claude works");
  await press(page, "Continue");

  await title(page, "Where should your backups go?");
  await page.getByRole("button", { name: /^In OneDrive/ }).click();
  await title(page, "Keep new agents in “OneDrive”?");
  await press(page, "Keep new agents here");
  await expect(page.getByText("From now on, Agent Hub makes them by itself.")).toBeVisible();
  await press(page, "Continue");
  await title(page, "Do you want a copy on GitHub?");
  await press(page, "Not now");

  await expect(page.getByRole("heading", { name: /^You already have \d+ agents here/ })).toBeVisible();
  await press(page, "Add one more");
  await title(page, "What should your agent help you with?");
  await page.getByRole("button", { name: "Knot bracelets" }).click();
  await page.getByLabel("Name").fill("Setup bracelets");
  await press(page, "Next");
  await expect(page.getByText("Home › OneDrive › Agents › Setup bracelets")).toBeVisible();
  await expect(page.getByText("OneDrive already keeps this folder online.")).toBeVisible();
  await press(page, "Create the agent");
  await expect(page.getByText("Setup bracelets is here")).toBeVisible();
  await press(page, "Continue");

  await title(page, "Do you want to use it from your phone?");
  await press(page, "Set up my phone");
  await title(page, "Install Tailscale");
  await fake(page, "needs_login");
  await title(page, "Sign in to Tailscale");
  await fake(page, "ready");
  await expect(page.getByRole("img", { name: "QR code of the address" })).toBeVisible();
  await press(page, "It opens on my phone");

  await title(page, "Your agents work while this computer is on");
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
  await changeSetup(page, { do: "settle", part: "backups", as: "done" });
  await changeSetup(page, { do: "settle", part: "agent", as: "done" });
  await page.goto("/setup");
  await press(page, "Not now");
  await title(page, "Your agents work while this computer is on");
  const map = page.getByRole("navigation", { name: "Parts of the setup" });
  await expect(map.getByRole("button", { name: /Other devices: For later/ })).toBeVisible();

  const other = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await other.goto(new URL("/", page.url()).toString());
  await title(other, "Your agents work while this computer is on");
  await press(other, "Leave and finish later");
  await title(other, "My agents");
  await other.close();

  await map.getByRole("button", { name: /Other devices/ }).click();
  await title(page, "Do you want to use it from your phone?");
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
  await title(page, "Which AI do you use already?");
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

test("one AI that is ready is one tap away", async ({ page }) => {
  await setEngine(page, "claude-code", ready);
  await page.goto("/setup");
  await title(page, "You already have Claude on this computer");
  await expect(page.locator(".engine-card")).toHaveCount(0);
  await press(page, "Use Claude");
  await title(page, "Claude works");
  await press(page, "Continue");
  await title(page, "Where should your backups go?");
});

test("with two ready, the choice is between only those", async ({ page }) => {
  await setEngine(page, "claude-code", ready);
  await setEngine(page, "codex", ready);
  await page.goto("/setup");
  await title(page, "Which AI do you want to use?");
  await expect(page.locator(".engine-card")).toHaveText([/^Claude/, /^ChatGPT/]);
  await press(page, "Choose another AI");
  await expect(page.locator(".engine-card:visible")).toHaveText([/^Claude/, /^ChatGPT/, /^Antigravity/]);
  await press(page, "Back");
  await pickEngine(page, "codex");
  await title(page, "ChatGPT works");
});

test("an AI that is there, but signed out, says so", async ({ page }) => {
  await setEngine(page, "codex", { installed: true, loggedIn: false });
  await page.goto("/setup");
  await expect(page.locator('[data-engine="codex"]')).toContainText("You only need to sign in");
  await expect(page.locator(".engine-card__state")).toHaveCount(1);
});

test("the first words show once: a person who comes back goes on in the middle", async ({
  page,
  browser,
}) => {
  await startSetup(page, true);
  await page.goto("/setup");
  await press(page, "Start");
  await title(page, "Which AI do you use already?");
  const other = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await other.goto(new URL("/", page.url()).toString());
  await title(other, "Which AI do you use already?");
  await other.close();
});

test("a long install shows examples below it, and nothing moves", async ({ page }) => {
  await setEngine(page, "pi", { installed: false, loggedIn: false, installWaits: true });
  await page.goto("/setup");
  await pickEngine(page, "pi");
  await press(page, "Install");
  const bar = page.getByRole("progressbar");
  await expect(bar).toHaveAttribute("aria-valuenow", "50");
  const places = (): Promise<unknown[]> =>
    Promise.all([
      bar.boundingBox(),
      page.getByRole("button", { name: "Choose another AI" }).boundingBox(),
      page.getByRole("button", { name: "Leave and finish later" }).boundingBox(),
    ]);
  const before = await places();
  await expect(page.getByText("Meanwhile, see what it will do for you:")).toBeVisible();
  expect(await places()).toEqual(before);
});

test("with reduced motion the example is whole and still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startSetup(page, true);
  await page.goto("/setup");
  await expect(page.locator(".scene__sheet")).toHaveCSS("opacity", "1");
  const moving = page.locator(".scene").evaluate((scene) => scene.getAnimations({ subtree: true }).length);
  expect(await moving).toBe(0);
});

test("on a phone the parts are one thin line, and the main button needs no scroll", async ({ page }) => {
  await startSetup(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/setup");
  await expect(page.getByRole("button", { name: "Start" })).toBeInViewport();
  await press(page, "Start");
  const map = page.getByRole("navigation", { name: "Parts of the setup" });
  await expect(map.getByText("Devices")).toBeHidden();
  await map.getByRole("button", { name: /Other devices/ }).click();
  await title(page, "Do you want to use it from your phone?");
  await expect(page.getByRole("button", { name: "Set up my phone" })).toBeInViewport();
  // The way back to the part before.
  await press(page, "Go back to: Your first agent");
  await expect(page.getByRole("heading", { name: /^You already have \d+ agents here/ })).toBeVisible();
});

test("the keyboard goes to the title of each new step, and to a field that waits", async ({ page }) => {
  await changeSetup(page, { do: "open", part: "agent" });
  await page.goto("/setup");
  const before = page.getByRole("button", { name: /^Go back to/ });
  await expect(before).toBeVisible();
  await page.getByRole("button", { name: "Add one more" }).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await page.getByRole("button", { name: "Invoices" }).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByLabel("Name")).toBeFocused();
  // This step has a way back of its own, and one is enough.
  await expect(page.getByRole("button", { name: "Back", exact: true })).toBeVisible();
  await expect(before).toBeHidden();
});

test("the button of the phone step is in sight on a low laptop", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 640 });
  await changeSetup(page, { do: "open", part: "phone" });
  await page.goto("/setup");
  await press(page, "Set up my phone");
  await page.request.post("/api/remote/fake", { data: { stage: "ready" } });
  await expect(page.locator(".remote-qr")).toBeVisible();
  await expect(page.locator(".setup__step .ui-button--primary")).toBeInViewport({ ratio: 1 });
});

test("an AI that does not answer leaves the way to another one", async ({ page }) => {
  await setEngine(page, "claude-code", ready);
  await page.route("**/validate", (route) =>
    route.fulfill({ json: { ok: false, problem: "usage-limit", detail: "" } }),
  );
  await page.goto("/setup");
  await press(page, "Use Claude");
  await title(page, "Claude does not answer yet");
  await press(page, "Choose another AI");
  await title(page, "Which AI do you want to use?");
  await expect(page.locator(".engine-card:visible")).toHaveCount(3);
});

test("a check that ends after the person left does not choose that AI", async ({ page }) => {
  await setEngine(page, "claude-code", ready);
  let end = (): void => undefined;
  const waits = new Promise<void>((resolve) => {
    end = resolve;
  });
  await page.route("**/claude-code/validate", async (route) => {
    await waits;
    await route.fulfill({ json: { ok: true } });
  });
  const chosen: unknown[] = [];
  await page.route("**/api/engines/default", (route) => {
    chosen.push(route.request().postDataJSON());
    return route.continue();
  });
  await setEngine(page, "codex", ready);
  await page.goto("/setup");
  await pickEngine(page, "claude-code");
  await title(page, "Checking that Claude answers");
  await press(page, "Choose another AI");
  // The person has left only once the next screen shows.
  await title(page, "Which AI do you want to use?");
  const answered = page.waitForResponse("**/claude-code/validate");
  end();
  await answered;
  // The next AI goes its whole way, so the old check has had its time.
  await pickEngine(page, "codex");
  await title(page, "ChatGPT works");
  await press(page, "Continue");
  await title(page, "Where should your backups go?");
  expect(chosen).toEqual([{ engine: "codex" }]);
});

test("each part has one title, one main button at most, and nothing beside the step", async ({ page }) => {
  for (const width of [390, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const part of ["ai", "backups", "agent", "phone", "computer"]) {
      await changeSetup(page, { do: "open", part });
      await page.goto("/setup");
      const heading = page.getByRole("heading", { level: 1 });
      await expect(heading).toHaveCount(1);
      expect(await page.locator(".setup__step .ui-button--primary").count()).toBeLessThanOrEqual(1);
      await expect(page.getByRole("complementary")).toHaveCount(0);
      const box = await page.locator(".setup__main").boundingBox();
      expect(box?.width).toBeLessThanOrEqual(640);
      // In the middle of the window.
      expect(Math.abs((box?.x ?? 0) + (box?.width ?? 0) / 2 - width / 2)).toBeLessThanOrEqual(8);
    }
  }
  // The updates need no answer, so they stay in settings.
  await expect(page.getByRole("switch")).toHaveCount(2);
});

test("a saved folder never looks unsafe, also when the news of the server is late", async ({ page }) => {
  // No event reaches the page.
  await page.routeWebSocket("**/api/events", () => undefined);
  await changeSetup(page, { do: "open", part: "backups" });
  await page.goto("/setup");
  await page.getByRole("button", { name: /^In OneDrive/ }).click();
  await press(page, "Keep new agents here");
  await title(page, "Your backups are on");
});

test("a question about GitHub that fails is no failed sign-in", async ({ page }) => {
  await changeSetup(page, { do: "open", part: "backups" });
  await page.request.post("/api/backups/demo", { data: { scene: "real" } });
  await page.route("**/api/backups/github", (route) => route.abort(), { times: 1 });
  await page.goto("/setup");
  await title(page, "Your backups are on");
  await press(page, "Continue");
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Your backups are on");
  await expect(page.getByText("GitHub is not connected")).toHaveCount(0);
});

test("the way back from GitHub leads to the folder", async ({ page }) => {
  await changeSetup(page, { do: "open", part: "backups" });
  await page.goto("/setup");
  await press(page, "Not now");
  await title(page, "Do you want a copy on GitHub?");
  // One way back on the screen, also in the step that makes an account.
  const before = page.getByRole("button", { name: /^Go back to/ });
  await expect(before).toBeHidden();
  await press(page, "I do not have one");
  await title(page, "Make your account");
  await expect(before).toBeHidden();
  await press(page, "Go back");
  await press(page, "Back");
  await title(page, "Where should your backups go?");
  await expect(before).toBeVisible();
});

test("a place that is there leads with the way on, and more places wait behind a button", async ({
  page,
}) => {
  await changeSetup(page, { do: "open", part: "backups" });
  await page.request.post("/api/backups/demo", { data: { scene: "real" } });
  await page.goto("/setup");
  await expect(page.getByRole("button", { name: "Continue" })).toBeInViewport();
  await press(page, "Add another place");
  await title(page, "Where should your backups go?");
  // The way back does not turn a backup that works into "for later".
  await press(page, "Back");
  await press(page, "Continue");
  await press(page, "Not now");
  await expect(page.getByRole("button", { name: /Backups: Done/ })).toBeVisible();
});

test("the agents of another computer wait in the cloud folder, and the setup goes on with them", async ({
  page,
}) => {
  await changeSetup(page, { do: "settle", part: "ai", as: "done" });
  await page.goto("/setup");
  await page.getByRole("button", { name: /^In Google Drive/ }).click();
  await press(page, "Keep new agents here");
  await expect(page.getByRole("heading", { name: "There is an agent here already" })).toBeVisible();
  await expect(page.getByText("Trip planner")).toBeVisible();
  await press(page, "Use it");
  await press(page, "Continue");
  await press(page, "Not now");
  await expect(page.getByText("Trip planner is here")).toBeVisible();
});

test("a person who leaves the folder for later still gets the offer of GitHub", async ({ page }) => {
  await changeSetup(page, { do: "settle", part: "ai", as: "done" });
  await page.goto("/setup");
  await press(page, "Not now");
  await title(page, "Do you want a copy on GitHub?");
  await press(page, "Not now");
  await expect(page.getByRole("button", { name: /Backups: For later/ })).toBeVisible();
});

test("the backup of an old computer leads to its restore, and the setup goes on with the agent", async ({
  page,
}) => {
  await changeSetup(page, { do: "settle", part: "ai", as: "done" });
  // On a new computer, no agent of the backup is in the list.
  const id = await agentId(page, "Knot bracelets");
  const { agent } = (await (await page.request.get(`/api/agents/${id}`)).json()) as {
    agent: { folder: string; color: string; icon: string };
  };
  expect((await page.request.delete(`/api/agents/${id}`)).ok()).toBe(true);
  await page.request.post("/api/backups/demo", { data: { scene: "real" } });
  await page.goto("/setup");
  await press(page, "Add another place");
  await page.getByRole("button", { name: /^On another disk/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Open Backup disk", exact: true }).click();
  await expect(dialog.getByRole("navigation").getByText("Backup disk")).toBeVisible();
  await dialog.getByRole("button", { name: "Choose this folder" }).click();
  await press(page, "Keep copies here");
  // The disk also keeps the copies of agents that other specs made.
  await expect(page.getByRole("heading", { name: /^There is a backup of/ })).toBeVisible();
  await press(page, "Restore an agent");
  await page.getByRole("button", { name: "Knot bracelets" }).click();
  await page.getByRole("button", { name: "The newest copy" }).click();
  await page.getByRole("button", { name: "As a new agent" }).click();
  await dialog.getByRole("button", { name: "Restore" }).click();
  await press(page, "Continue");
  await expect(page.getByText("From now on, Agent Hub makes them by itself.")).toBeVisible();
  await press(page, "Continue");
  await press(page, "Not now");
  await expect(page.getByText("Knot bracelets is here")).toBeVisible();
  // Leaves the demo as it was.
  await page.request.delete(`/api/agents/${await agentId(page, "Knot bracelets")}`);
  const back = await page.request.post("/api/agents/add", {
    data: { folder: agent.folder, name: "Knot bracelets", color: agent.color },
  });
  const added = (await back.json()) as { id: string };
  await page.request.patch(`/api/agents/${added.id}`, { data: { icon: agent.icon } });
});

test("a folder on the same disk says so, and another disk warns before it holds the only copy", async ({
  page,
}) => {
  await changeSetup(page, { do: "open", part: "backups" });
  await page.goto("/setup");
  const dialog = page.getByRole("dialog");
  const pick = async (name: string): Promise<void> => {
    await page.getByRole("button", { name: /^On another disk/ }).click();
    await dialog.getByRole("button", { name: `Open ${name}`, exact: true }).click();
    await expect(dialog.getByRole("navigation").getByText(name)).toBeVisible();
    await dialog.getByRole("button", { name: "Choose this folder" }).click();
  };
  await pick("Pictures");
  await expect(page.getByRole("heading", { name: "Does a program keep “Pictures” online?" })).toBeVisible();
  await press(page, "No, or I do not know");
  await expect(page.getByRole("heading", { name: "This folder is on the same disk" })).toBeVisible();
  await press(page, "Choose another place");
  await pick("Backup disk");
  await press(page, "Keep new agents there");
  await expect(page.getByRole("heading", { name: "A disk alone does not keep them safe" })).toBeVisible();
  await press(page, "Back");
  await expect(page.getByRole("heading", { name: "Where should your backups go?" })).toBeVisible();
});

test("settings run the setup again", async ({ page }) => {
  await endSetup(page);
  await page.goto("/settings");
  await page.locator('[data-area="setup"]').click();
  await press(page, "Yes, run it again");
  // No first words: this person has a helper already.
  await title(page, "Which AI do you want to use?");
});

test("a person changes the AI although one is ready", async ({ page }) => {
  await page.request.post("/api/engines/codex/fake-reset", { data: { installed: true, loggedIn: true } });
  await page.request.put("/api/engines/default", { data: { engine: "codex" } });
  await page.goto("/setup");
  await title(page, "You already have ChatGPT on this computer");
  await press(page, "Choose another AI");
  await pickEngine(page, "antigravity");
  await title(page, "Install Antigravity");
  await press(page, "Choose another AI");
  await expect(page.locator(".engine-card:visible")).toHaveCount(3);
});

test("a step on the phone does not close what the person fills in on the computer", async ({ page }) => {
  await changeSetup(page, { do: "open", part: "agent" });
  await page.goto("/setup");
  await press(page, "Add one more");
  await press(page, "Class helper");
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
  await title(page, "Which AI do you use already?");
  expect(failed).toBe(3);
});

test("the person picks another language at any step, and it stays", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await startSetup(page, true);
  await page.goto("/setup");
  const languages = page.getByRole("combobox", { name: "Language" });
  await expect(languages).toHaveText("English");
  await languages.click();
  await page.getByRole("option", { name: "Español" }).click();
  await expect(page.getByRole("button", { name: "Empezar", exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await press(page, "Empezar");
  await title(page, "¿Qué IA usas ya?");
  // The step stays open.
  await page.getByRole("combobox", { name: "Idioma" }).click();
  await page.getByRole("option", { name: "Català" }).click();
  await title(page, "Quina IA fas servir ara?");
  await page.reload();
  await title(page, "Quina IA fas servir ara?");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // With the menu there, the settings have it.
  await page.goto("/help");
  await expect(page.getByRole("combobox")).toHaveCount(0);
});

test("with no cloud folder, the one answer about the backups stands on its own", async ({ page }) => {
  await changeSetup(page, { do: "open", part: "backups" });
  await page.goto("/setup");
  await title(page, "Where should your backups go?");
  await expect(page.locator(".backups-option").last()).toContainText("On another disk or folder");
  await page.route("**/api/backups/choices", (route) => route.fulfill({ json: [] }));
  await page.reload();
  await expect(page.locator(".backups-option")).toHaveCount(1);
  await expect(page.locator(".backups-option")).toContainText("Choose a disk or folder");
  // The settings ask about the folder of the agents, not about the backups.
  await page.goto("/settings/backups/home");
  await expect(page.getByRole("heading", { name: "Choose another folder" })).toBeVisible();
});

test("a help question opens over the step, and nothing in it leads out of the setup", async ({ page }) => {
  await changeSetup(page, { do: "open", part: "backups" });
  await page.goto("/setup");
  await title(page, "Where should your backups go?");
  const ask = page.getByRole("button", { name: "What do backups do?" });
  await ask.click();
  const help = page.getByRole("dialog", { name: "What do backups do?" });
  await expect(help).toBeVisible();
  await expect(help.locator("p").first()).toBeVisible();
  await expect(help.getByRole("link")).toHaveCount(0);
  await expect(page).toHaveURL(/\/setup$/);
  await help.getByRole("button", { name: "Close" }).click();
  await expect(help).toBeHidden();
  await expect(ask).toBeFocused();
  await title(page, "Where should your backups go?");
});

test("the settings show a setup that is not finished at the top, and it goes on there", async ({ page }) => {
  await changeSetup(page, { do: "open", part: "backups" });
  await page.goto("/setup");
  await press(page, "Leave and finish later");
  await page.goto("/settings");
  await expect(page.getByText("Run the setup again")).toHaveCount(0);
  await page.getByRole("link", { name: /^The setup is not finished/ }).click();
  await title(page, "Where should your backups go?");
  await endSetup(page);
  await page.goto("/settings");
  await expect(page.locator('[data-area="setup"]')).toBeVisible();
  await expect(page.getByRole("link", { name: /^The setup is not finished/ })).toHaveCount(0);
});
