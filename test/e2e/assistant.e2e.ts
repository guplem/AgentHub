import { expect, test, type Locator, type Page } from "@playwright/test";
import { fillPanel, makeAssistant, removeAssistants } from "./assistant-demo.ts";
import { changeSetup, endSetup, startSetup } from "./setup-demo.ts";

const press = (page: Page, name: string): Promise<void> =>
  page.getByRole("button", { name, exact: true }).click();
const suggestion = (page: Page): Locator => page.getByRole("button", { name: /Personal assistant/ });
const message = (page: Page): Locator => page.getByRole("textbox", { name: "Write to your agent" });
// A folder of an earlier run stays on the disk, so each run takes a new name.
const newName = (): string => `Nora ${String(Date.now())}`;

test.afterEach(async ({ page }) => {
  await removeAssistants(page);
});

test("the suggested assistant is made in a few taps, and its first chat is ready to send", async ({
  page,
}) => {
  await page.goto("/agents/new");
  await suggestion(page).click();
  await expect(page.getByRole("heading", { name: "What do you want to call it?" })).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("Personal assistant");
  await expect(page.getByText("Change what it helps you with")).toHaveCount(0);
  const name = newName();
  await page.getByLabel("Name").fill(name);
  await page.getByText("Change its colour and picture").click();
  await expect(page.getByRole("radio", { name: "Sea green", exact: true })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await press(page, "Next");
  await press(page, "Create the agent");
  await expect(message(page)).toHaveValue(/Let's get to know each other/);
  await expect(page.getByText("Your first message is written. Press the arrow to send it.")).toBeVisible();
  // Its skills wait: the one thing to do is to send the message.
  await expect(page.getByRole("button", { name: "Plan my week" })).toHaveCount(0);

  // Its panel offers the same talk, and shows what the memory holds.
  await page.getByRole("tab", { name: "Panel" }).click();
  const panel = page.frameLocator("iframe");
  await expect(panel.getByRole("button", { name: "Start" })).toBeVisible();

  // Nobody suggests a second one.
  await page.goto("/agents/new");
  await expect(page.getByRole("button", { name: "Class helper" })).toBeVisible();
  await expect(suggestion(page)).toHaveCount(0);
});

test("the person can leave the suggestion and make their own agent", async ({ page }) => {
  await page.goto("/agents/new");
  await suggestion(page).click();
  await press(page, "Back");
  await expect(suggestion(page)).toBeVisible();
  await press(page, "Something else");
  await page.getByLabel("In your own words").fill("Water the plants.");
  await press(page, "Next");
  await expect(page.getByLabel("Name")).toHaveValue("");
});

test("a button of the assistant's panel opens a chat with its words", async ({ page }) => {
  await page.goto("/");
  const id = await makeAssistant(page);
  await page.goto(`/agents/${id}/panel`);
  await page.frameLocator("iframe").getByRole("button", { name: "Start" }).click();
  await expect(message(page)).toHaveValue(/Let's get to know each other/);
});

test("the panel shows what the memory holds, by date, as soon as it changes", async ({ page }) => {
  await page.goto("/");
  const id = await makeAssistant(page);
  await page.goto(`/agents/${id}/panel`);
  await expect(page.frameLocator("iframe").getByRole("button", { name: "Start" })).toBeVisible();
  await fillPanel(page);
  // A changed panel loads in a second frame, which then takes the place of the first.
  const row = page.locator("iframe").last().contentFrame().locator(".row");
  await expect(row.first()).toHaveText(/^Today\s*Dentist at 17:30$/);
  await expect(row).toHaveCount(3);

  // With things to do and no main one, the page does not say that nothing is noted.
  await fillPanel(page, { focus: "", upcoming: [] });
  const shown = page.locator("iframe").last().contentFrame();
  await expect(shown.locator("#focus")).toHaveText("");
  await expect(shown.getByText("Fill in the school form")).toBeVisible();

  // Data that is not right never looks like a person that the assistant does not know.
  await fillPanel(page, {}, "{ met: true, }");
  await expect(page.getByRole("button", { name: "Ask the agent to fix it" })).toBeVisible();
});

test("the setup suggests the assistant, and its last screen opens the first talk", async ({ page }) => {
  await page.goto("/help");
  await startSetup(page);
  try {
    await changeSetup(page, { do: "settle", part: "ai", as: "done" });
    await changeSetup(page, { do: "settle", part: "backups", as: "done" });
    await page.goto("/setup");
    await press(page, "Add one more");
    await suggestion(page).click();
    const name = newName();
    await page.getByLabel("Name").fill(name);
    await press(page, "Next");
    await press(page, "Create the agent");
    await expect(page.getByText(`${name} is here`)).toBeVisible();
    for (const part of ["agent", "phone", "computer"])
      await changeSetup(page, { do: "settle", part, as: "done" });
    // An open page keeps its own place. Another visit goes on at the last screen.
    await page.goto("/setup");
    await press(page, "Start my first chat");
    await expect(message(page)).toHaveValue(/Let's get to know each other/);
  } finally {
    await endSetup(page);
  }
});
