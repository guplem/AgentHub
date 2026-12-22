import { expect, test, type Locator, type Page } from "@playwright/test";

const box = (page: Page): Locator => page.getByRole("textbox", { name: "Write to your agent" });
const reply = "Done. I made a short exercise with six questions, and the answers for you.";
const agent = "Knot bracelets";

async function openAgent(page: Page, name = agent): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: new RegExp(`^(New messages )?${name}`) }).click();
  await page.getByRole("tab", { name: "Chat" }).click();
  await expect(page.getByRole("button", { name: "New chat" })).toBeVisible();
}
async function startChat(page: Page, text: string): Promise<void> {
  await openAgent(page);
  await page.getByRole("button", { name: "New chat" }).click();
  await box(page).fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
}

test("the person writes, the agent answers, and the chat stays in the list", async ({ page }) => {
  await startChat(page, "Use a tool for a red bracelet");
  await expect(page.getByText(reply)).toBeVisible();
  await expect(page.getByText("Reads notes.md")).toBeHidden();
  await page.getByText("1 step").click();
  await expect(page.getByText("Reads notes.md")).toBeVisible();
  const row = page.getByRole("link", { name: /^Use a tool for a red bracelet/ });
  await expect(row).toHaveAttribute("aria-current", "page");
  // The person looks at it, so it is not unread.
  await expect(row.getByRole("img", { name: "Unread" })).toHaveCount(0);
  await box(page).fill("One more");
  await box(page).press("Enter");
  await expect(page.getByText(reply)).toHaveCount(2);
  await expect(box(page)).toHaveValue("");
  await page.reload();
  await expect(page.getByText(reply)).toHaveCount(2);
  // What was sent does not come back as unsent text.
  await page.getByRole("button", { name: "New chat" }).click();
  await expect(page.getByRole("heading", { name: "How can I help you?" })).toBeVisible();
  await expect(box(page)).toHaveValue("");
});

test("a card survives a reload, and the answer from another device closes it here", async ({
  page,
  browser,
}) => {
  await startChat(page, "Save it, approval please");
  await expect(
    page.getByRole("heading", { name: `${agent} wants to save or change something` }),
  ).toBeVisible();
  await page.reload();
  const allow = page.getByRole("button", { name: "Allow", exact: true });
  await expect(allow).toBeVisible();
  const other = await browser.newPage();
  await other.goto(page.url());
  await other.getByRole("button", { name: "Do not allow" }).click();
  await expect(other.getByText(reply)).toBeVisible();
  await other.close();
  await expect(allow).toHaveCount(0);
  await expect(page.getByText("You did not allow this")).toBeVisible();
  await expect(page.getByText(reply)).toBeVisible();
});

test("a question takes an option, or the person's own words", async ({ page }) => {
  await startChat(page, "Ask me a question");
  const send = page.getByRole("form").getByRole("button", { name: "Send" });
  await expect(send).toBeDisabled();
  await page.getByRole("radio", { name: /Short/ }).check();
  await page.getByLabel("Or write your own answer").fill("Five questions");
  await expect(page.getByRole("radio", { name: /Short/ })).not.toBeChecked();
  await send.click();
  await expect(page.getByText("Five questions")).toBeVisible();
  await expect(page.getByText(reply)).toBeVisible();
});

test("a message sent meanwhile waits, stop works, and a failure can be tried again", async ({ page }) => {
  await startChat(page, "Ask me a question");
  await expect(page.getByRole("radio", { name: /Short/ })).toBeVisible();
  await box(page).fill("And in blue");
  await box(page).press("Enter");
  await expect(page.getByText("Goes next, when it finishes this.")).toBeVisible();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByText("You stopped it.")).toBeVisible();
  await expect(page.getByText(reply)).toBeVisible();
  await box(page).fill("Now fail");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("heading", { name: "It could not finish" })).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Now fail")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "It could not finish" })).toHaveCount(1);
});

test("unsent text and files stay across a reload, and a message waits for the computer", async ({
  page,
  context,
}) => {
  await openAgent(page);
  await page.getByRole("button", { name: "New chat" }).click();
  await box(page).fill("Half a thought");
  await page
    .locator('input[type="file"]')
    .last()
    .setInputFiles({ name: "photo of a knot.txt", mimeType: "text/plain", buffer: Buffer.from("knot") });
  await expect(page.getByRole("button", { name: "Remove photo of a knot.txt" })).toBeVisible();
  await page.reload();
  await expect(box(page)).toHaveValue("Half a thought");
  await expect(page.getByRole("button", { name: "Remove photo of a knot.txt" })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("It goes out when your computer answers.")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(reply)).toBeVisible();
  await page.getByRole("link", { name: "Open photo of a knot.txt" }).click();
  await expect(page.getByText("knot", { exact: true })).toBeVisible();
});

test("a message to a chat that was deleted meanwhile can go in a new one", async ({ page, context }) => {
  await startChat(page, "Soon gone");
  await expect(page.getByText(reply)).toBeVisible();
  const id = page.url().split("/").at(-1) ?? "";
  await context.setOffline(true);
  await box(page).fill("Still here?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("button", { name: "Remove", exact: true })).toBeVisible();
  await page.request.delete(`/api/chats/${id}`);
  await context.setOffline(false);
  await page.getByRole("button", { name: "Send it in a new chat" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Still here?" })).toBeVisible();
  await expect(page.getByText(reply)).toBeVisible();
});

test("the keyboard and a screen reader follow a card", async ({ page }) => {
  await startChat(page, "One approval more");
  await expect(page.getByRole("status").getByText("Needs your answer")).toBeAttached();
  await page.getByRole("button", { name: "Allow", exact: true }).press("Enter");
  await expect(page.locator(".chats-settled")).toBeFocused();
  await expect(page.getByRole("status").getByText("The answer is here")).toBeAttached();
});

test("a skill starts with one tap", async ({ page }) => {
  await openAgent(page);
  await page.getByRole("button", { name: "New chat" }).click();
  await page
    .getByRole("group", { name: "Things it can do" })
    .getByRole("button", { name: "Price list" })
    .click();
  await expect(page.getByText(reply)).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Price list" })).toBeVisible();
});

test("a chat can be renamed and deleted", async ({ page }) => {
  await startChat(page, "To delete");
  await expect(page.getByText(reply)).toBeVisible();
  await page.getByRole("button", { name: "Rename" }).click();
  // The name is ready to type over.
  await expect(page.getByRole("dialog").getByLabel("Name")).toBeFocused();
  await page.keyboard.type("Blue bracelet");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 2, name: "Blue bracelet" })).toBeVisible();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByRole("link", { name: /^Blue bracelet/ })).toHaveCount(0);
});

test("My agents shows what is new and who needs the person", async ({ page }) => {
  await page.goto("/");
  const tile = page.getByRole("button", { name: /^(New messages )?Class helper/ });
  await expect(tile).toContainText("1 unread");
  await tile.click();
  await page.getByRole("link", { name: /^Correct the unit 3 exam/ }).click();
  await expect(page.getByText("The average is")).toBeVisible();
  await expect(page.getByRole("img", { name: "Unread" })).toHaveCount(0);
  await page.getByRole("link", { name: "My agents" }).click();
  await expect(tile).toContainText("Today");
});

test("on a phone, the conversation covers the screen and goes back to the list", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await openAgent(page, "Class helper");
  await page.getByRole("link", { name: /^A Roman adventure/ }).click();
  await expect(page.getByText("25 minutes")).toBeVisible();
  const send = await page.getByRole("button", { name: "Send" }).boundingBox();
  expect(send === null ? 0 : send.y + send.height).toBeLessThanOrEqual(844);
  await page.getByRole("link", { name: "Chats", exact: true }).click();
  await expect(page.getByRole("link", { name: /^Ideas for the spring trip/ })).toBeVisible();
  await page.close();
});

test("an AI at its limit says so calmly, with the time, and one with no credit says what to do", async ({
  page,
}) => {
  await startChat(page, "Reach the limit");
  await expect(
    page.getByRole("heading", { name: "You have used all that this AI gives you for now" }),
  ).toBeVisible();
  await expect(page.getByText(/^It works again (tomorrow|on \w+) at/)).toBeVisible();
  await startChat(page, "No credit");
  await expect(
    page.getByRole("heading", { name: "The account of this AI has no credit left" }),
  ).toBeVisible();
});
