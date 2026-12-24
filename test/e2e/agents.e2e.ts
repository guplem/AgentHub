import { expect, test, type Locator, type Page } from "@playwright/test";
import { ready, setEngine } from "./engines-demo.ts";

const tile = (page: Page, name: string): Locator =>
  // An agent with news says "New messages" first.
  page.getByRole("button", { name: new RegExp(`^(New messages )?${name}`) });
const row = (page: Page, name: string): Locator => page.getByRole("link", { name: new RegExp(`^${name}`) });

async function openAgent(page: Page, name: string): Promise<void> {
  await page.goto("/");
  await tile(page, name).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await page.getByRole("tab", { name: "Files" }).click();
}

test("the grid shows the demo agents and the two new tiles, and a tile opens its agent", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Class helper", "Gym routines", "Home recipes", "Knot bracelets", "Invoices"]) {
    await expect(tile(page, name)).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "Create an agent" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a folder I already have" })).toBeVisible();
  await tile(page, "Gym routines").click();
  await expect(page.getByRole("heading", { level: 1, name: "Gym routines" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Files" })).toBeVisible();
});

test("the files of Class helper show its parts and skills, and open Markdown", async ({ page }) => {
  await openAgent(page, "Class helper");
  for (const name of ["About this agent", "Memory", "Made for you", "Panel"]) {
    await expect(row(page, name)).toBeVisible();
  }
  await expect(row(page, "Create exercise")).toBeVisible();
  // A skill has the same plain name in the list, in its page and in the chat.
  await row(page, "Correct exam").click();
  await expect(page.getByRole("heading", { level: 3, name: "Correct exam" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Where you are" })).toHaveText("Files/Procedures");
  await page.goBack();
  // The panel opens as the panel, not as code.
  await row(page, "Panel").click();
  await expect(page.locator("iframe")).toBeVisible();
  await page.getByRole("tab", { name: "Files" }).click();
  await row(page, "Memory").click();
  await row(page, "Class").click();
  await expect(page.getByRole("heading", { name: "Class 4B" })).toBeVisible();
});

test("a file that did not load says so, and comes after one more try", async ({ page }) => {
  await page.route("**/file?path=memory*", (route) => route.abort(), { times: 1 });
  await openAgent(page, "Class helper");
  await row(page, "Memory").click();
  await row(page, "Class").click();
  await expect(page.getByText("This file is not there any more.")).toBeHidden();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Class 4B" })).toBeVisible();
});

test("the made-for-you folder lists the files, with a download and a PDF view", async ({ page }) => {
  await openAgent(page, "Class helper");
  await row(page, "Made for you").click();
  await expect(row(page, "A day in Rome.pdf")).toBeVisible();
  await expect(row(page, "Term 2 marks.xlsx")).toBeVisible();

  await row(page, "Term 2 marks.xlsx").click();
  await expect(page.getByRole("link", { name: "Download" })).toHaveAttribute("download", /.+/);

  await page.goBack();
  await row(page, "A day in Rome.pdf").click();
  const frame = page.locator("iframe");
  await expect(frame).toBeVisible();
  const src = await frame.getAttribute("src");
  expect(src).not.toBeNull();
  const response = await page.request.get(src ?? "");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/pdf");
});

test("an older layout still shows its exports, with an accent in the name", async ({ page }) => {
  await openAgent(page, "Home recipes");
  await row(page, "Made for you").click();
  await row(page, "Menú de la semana").click();
  await expect(page.getByRole("heading", { name: "Menu of the week" })).toBeVisible();
  await expect(page.getByText("Monday: lentil stew")).toBeVisible();
});

test("an agent with only CLAUDE.md has no warning and lists its commands", async ({ page }) => {
  await openAgent(page, "Knot bracelets");
  await expect(row(page, "New pattern")).toBeVisible();
  await expect(row(page, "Price list")).toBeVisible();
  await expect(page.getByRole("note")).toHaveCount(0);
});

test("an agent can be created in three steps", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create an agent" }).click();
  await expect(page.getByRole("heading", { name: "Create an agent" })).toBeVisible();
  await page.getByRole("button", { name: "Something else" }).click();
  await page.getByLabel("In your own words").fill("Test the app.");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Name").fill("E2E helper");
  await page.getByText("Change its colour and picture").click();
  await page.getByRole("radio", { name: "Green", exact: true }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator(".agents-create__path")).toContainText("Documents › Agents › E2E helper");
  await page.getByRole("button", { name: "Create the agent" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "E2E helper" })).toBeVisible();
  // A new chat opens, with a message that finishes the agent, and says what to do with it.
  await expect(page.getByText("Your first message is written. Press the arrow to send it.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Write to your agent" })).toHaveValue(/Test the app\./);
  // The form is done: Back does not open an empty one.
  await page.goBack();
  await expect(page.getByRole("heading", { name: "My agents" })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", { level: 1, name: "E2E helper" })).toBeVisible();
  await page.getByRole("tab", { name: "Files" }).click();
  await expect(row(page, "About this agent")).toBeVisible();
  await page.getByRole("link", { name: "My agents" }).click();
  await expect(tile(page, "E2E helper")).toBeVisible();
});

test("Back in the browser goes one step in Create an agent, and keeps the text", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create an agent" }).click();
  await expect(page.getByRole("link", { name: "My agents" })).toBeVisible();
  await page.getByRole("button", { name: "Something else" }).click();
  await page.getByLabel("In your own words").fill("Water my plants.");
  // Only the way back of the form shows now.
  await expect(page.getByRole("link", { name: "My agents" })).toHaveCount(0);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Write a name first.")).toBeVisible();
  await page.getByLabel("Name").fill("Plants");
  await expect(page.getByText("Write a name first.")).toHaveCount(0);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator(".agents-create__path")).toContainText("Plants");
  // Back closes the folder picker, and nothing else.
  await page.getByRole("button", { name: "Change", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.locator(".agents-create__path")).toContainText("Plants");
  await page.goBack();
  await expect(page.getByLabel("Name")).toHaveValue("Plants");
  await page.goBack();
  await expect(page.getByLabel("In your own words")).toHaveValue("Water my plants.");
  await page.goForward();
  await expect(page.getByLabel("Name")).toHaveValue("Plants");
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("button", { name: "Something else" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "My agents" })).toBeVisible();
});

test("a reload and a help page keep the text of Create an agent, and its way back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create an agent" }).click();
  await page.getByRole("button", { name: "Something else" }).click();
  await page.getByLabel("In your own words").fill("Water my plants.");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Name").fill("Plants");
  await page.reload();
  await expect(page.getByLabel("Name")).toHaveValue("Plants");
  await page.getByRole("link", { name: "How do I make a good agent?" }).click();
  await expect(page).toHaveURL(/\/help/);
  await page.goBack();
  await expect(page.getByLabel("Name")).toHaveValue("Plants");
  await page.goBack();
  await expect(page.getByLabel("In your own words")).toHaveValue("Water my plants.");
  await page.goBack();
  await expect(page.getByRole("button", { name: "Something else" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "My agents" })).toBeVisible();
  // A new visit starts empty.
  await page.getByRole("button", { name: "Create an agent" }).click();
  await page.getByRole("button", { name: "Something else" }).click();
  await expect(page.getByLabel("In your own words")).toHaveValue("");
});

test("the settings change the name, the trust, and remove the agent", async ({ page }) => {
  await openAgent(page, "E2E helper");
  await page.getByRole("link", { name: "Agent settings" }).click();
  await page.getByLabel("Name").fill("E2E half way");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  // It also saves when the person leaves at once.
  await page.getByLabel("Name").fill("E2E renamed");
  await page.getByRole("link", { name: "Back to the agent" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "E2E renamed" })).toBeVisible();
  await page.getByRole("link", { name: "Agent settings" }).click();
  await expect(page.getByLabel("Name")).toHaveValue("E2E renamed");

  const colour = page.getByRole("radio", { name: "Purple", exact: true });
  const picture = page.getByRole("radio", { name: "Sport", exact: true });
  const engine = page.getByRole("group", { name: "Its AI" }).getByRole("radio", { name: "ChatGPT" });
  const backup = page.getByRole("switch", { name: "Include in backups" });
  // Each change shows once the server saved it; wait for it, so the reload cancels nothing.
  await colour.click();
  await expect(colour).toHaveAttribute("aria-checked", "true");
  await picture.click();
  await expect(picture).toHaveAttribute("aria-checked", "true");
  // Only the AI in use shows, until the person wants another one.
  await expect(engine).toHaveCount(0);
  await page.getByRole("button", { name: "Choose another AI" }).click();
  await engine.click();
  await expect(engine).toBeChecked();
  await backup.click();
  await expect(backup).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await expect(colour).toHaveAttribute("aria-checked", "true");
  await expect(picture).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Choose another AI" }).click();
  await expect(engine).toBeChecked();
  await expect(backup).toHaveAttribute("aria-checked", "false");

  await page.getByRole("link", { name: "Back to the agent" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "E2E renamed" })).toBeVisible();

  await page.getByRole("link", { name: "Agent settings" }).click();
  const trust = page.getByRole("switch", { name: "Full trust" });
  await expect(trust).toHaveAttribute("aria-checked", "false");
  await trust.click();
  // Full trust asks first; "Keep asking me" leaves it off.
  await page.getByRole("dialog").getByRole("button", { name: "Keep asking me" }).click();
  await expect(trust).toHaveAttribute("aria-checked", "false");
  await trust.click();
  await page.getByRole("dialog").getByRole("button", { name: "Give full trust" }).click();
  await expect(trust).toHaveAttribute("aria-checked", "true");

  await page.getByRole("button", { name: "Remove from my agents" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("heading", { name: "My agents" })).toBeVisible();
  await expect(tile(page, "Class helper")).toBeVisible();
  await expect(tile(page, "E2E renamed")).toHaveCount(0);
});

test("a name that could not be saved says so, also after the person left", async ({ page, context }) => {
  await openAgent(page, "Invoices");
  await page.getByRole("link", { name: "Agent settings" }).click();
  await page.getByLabel("Name").fill("Bills");
  await context.setOffline(true);
  await page.getByRole("link", { name: "Back to the agent" }).click();
  await expect(page.getByText("We could not save this. Try again.")).toBeVisible();
  await context.setOffline(false);
});

test("a folder that exists can be added, then removed", async ({ page }) => {
  await page.goto("/agents/add");
  await page.getByRole("button", { name: "Open Documents" }).click();
  await page.getByRole("button", { name: "Open School" }).click();
  const way = page.getByRole("navigation", { name: "Current folder" });
  await expect(way).toHaveText("DocumentsSchool");
  // Each part of the way goes there.
  await way.getByRole("button", { name: "Documents" }).click();
  await expect(way).toHaveCount(0);
  // The pressed part is gone, so the keyboard goes on from the place.
  await expect(page.getByRole("button", { name: "Documents", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Open School" }).click();
  // Nothing offers to make a folder where the person looks for one that is there.
  await expect(page.getByRole("button", { name: "New folder" })).toHaveCount(0);
  await page.getByRole("button", { name: "Add this folder" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "School" })).toBeVisible();
  await expect(page.getByRole("note")).toContainText("no description yet");
  await page.getByRole("link", { name: "Agent settings" }).click();
  await page.getByRole("button", { name: "Remove from my agents" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("heading", { name: "My agents" })).toBeVisible();
  await expect(tile(page, "School")).toHaveCount(0);
});

test("a folder that is in the list already says so beside the button, in sight", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/agents/add");
  for (const name of ["Documents", "Agents", "Class helper 4B"])
    await page.getByRole("button", { name: `Open ${name}`, exact: true }).click();
  await page.getByRole("button", { name: "Add this folder" }).click();
  await expect(page.getByText("This folder is already in your list.")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("link", { name: "Open Class helper" })).toBeInViewport({ ratio: 1 });
});

test("the folder picker can make a new folder", async ({ page }) => {
  await page.goto("/agents/new");
  await page.getByRole("button", { name: "Class helper" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Change", exact: true }).click();
  await page.getByRole("button", { name: "New folder" }).click();
  await page.getByLabel("Name of the new folder").fill("E2E made");
  // Choosing now would take the folder around it, and drop the name.
  await expect(page.getByRole("button", { name: "Choose this folder" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Create", exact: true })).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "Current folder" })).toContainText("E2E made");
});

test("an unknown agent address says so", async ({ page }) => {
  await page.goto("/agents/nobody");
  await expect(page.getByText("This agent is not in your list")).toBeVisible();
});

test("the settings show what the agent may do without asking, and it asks again after one tap", async ({
  page,
}) => {
  await openAgent(page, "Class helper");
  await page.getByRole("link", { name: "Agent settings" }).click();
  await expect(page.getByText("it asks you before each thing", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Back to the agent" }).click();
  await page.getByRole("tab", { name: "Chat" }).click();
  await page.getByRole("textbox").last().fill("approval please");
  await page.getByRole("textbox").last().press("Enter");
  await page.getByRole("button", { name: "Allow, and do not ask again" }).click();
  await expect(page.getByText("Done. I made a short exercise", { exact: false }).last()).toBeVisible();
  await page.getByRole("link", { name: "Agent settings" }).click();
  await expect(page.getByText("Change files outside its folder")).toBeVisible();
  await page.getByRole("button", { name: "Ask me again" }).click();
  await expect(page.getByText("Change files outside its folder")).toHaveCount(0);
});

test("an AI that is not ready can be set up from the agent settings", async ({ page }) => {
  await page.goto("/");
  await setEngine(page, "pi", { installed: false, loggedIn: false });
  await openAgent(page, "Class helper");
  await page.getByRole("link", { name: "Agent settings" }).click();
  await page.getByRole("button", { name: "Choose another AI" }).click();
  await page.getByRole("link", { name: "Set up Pi" }).click();
  await expect(page.getByRole("heading", { name: "Install Pi" })).toBeVisible();
  await setEngine(page, "pi", ready);
});

test("a form that missed the usual place asks for it again", async ({ page }) => {
  let missed = false;
  await page.route("**/api/agents/defaults", (route) => {
    if (missed) return route.continue();
    missed = true;
    return route.abort();
  });
  await page.goto("/agents/new");
  await page.getByRole("button", { name: "Gym routines" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("button", { name: "Create the agent" })).toBeEnabled();
});

test("a new procedure and a change start in a chat that the person finishes", async ({ page }) => {
  await openAgent(page, "Class helper");
  await page.getByRole("button", { name: "New procedure" }).click();
  const box = page.getByRole("textbox", { name: "Write to your agent" });
  await expect(box).toHaveValue(/It is for: $/);
  await expect(page.getByText("Finish the sentence below")).toBeVisible();
  // Another button takes the place of the sentence that was not finished.
  await page.getByRole("tab", { name: "Files" }).click();
  await page.getByRole("button", { name: "Change: Correct exam" }).click();
  await expect(box).toHaveValue("I want to change the procedure “Correct exam”.\n\nFrom now on: ");
  await expect(box).toBeFocused();
  await page.keyboard.type("use green");
  await expect(box).toHaveValue(/From now on: use green$/);
  await box.fill("");
  // The page of a part has the same way, and a result has none.
  await page.getByRole("tab", { name: "Files" }).click();
  await row(page, "About this agent").click();
  await page.getByRole("button", { name: "Change", exact: true }).click();
  await expect(box).toHaveValue(/how you behave/);
  await box.fill("");
  await page.getByRole("tab", { name: "Files" }).click();
  await row(page, "Made for you").click();
  await row(page, "A day in Rome.pdf").click();
  await expect(page.getByRole("link", { name: "Download" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Change", exact: true })).toHaveCount(0);
});
