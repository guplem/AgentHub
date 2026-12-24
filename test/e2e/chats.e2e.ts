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
  await expect(page.getByText("notes.md")).toBeHidden();
  await page.getByText("1 step").click();
  await expect(page.getByText("notes.md")).toBeVisible();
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

test("a text in the main box answers the question that waits", async ({ page }) => {
  await startChat(page, "Ask me a question");
  await expect(page.getByRole("radio", { name: /Short/ })).toBeVisible();
  const answer = page.getByRole("textbox", { name: "Write your answer" });
  await answer.fill("Seven questions");
  await answer.press("Enter");
  await expect(page.locator(".chats-settled")).toContainText("Seven questions");
  await expect(page.getByText(reply)).toBeVisible();
  await expect(box(page)).toHaveValue("");
});

test("a question is in sight from its top on a low window, and the answer after it too", async ({
  browser,
}) => {
  const page = await browser.newPage({ viewport: { width: 1024, height: 480 } });
  await startChat(page, "Ask me a question");
  const title = page.getByRole("heading", { name: `${agent} has a question for you` });
  await expect(title).toBeInViewport({ ratio: 1 });
  // A message that is no answer waits below the card, in sight.
  await expect(page.getByRole("group", { name: "Things it can do" })).toHaveCount(0);
  await page
    .locator('input[type="file"]')
    .last()
    .setInputFiles({ name: "knot.txt", mimeType: "text/plain", buffer: Buffer.from("knot") });
  await expect(page.getByRole("button", { name: "Remove knot.txt" })).toBeVisible();
  await page.getByRole("button", { name: "Send" }).last().click();
  await expect(page.getByText("Goes next, after you answer.")).toBeInViewport();
  await page.getByRole("button", { name: "Do not send" }).click();
  await page.getByRole("button", { name: "Remove knot.txt" }).click();
  await page.getByRole("radio", { name: /Short/ }).check();
  await page.getByRole("form").getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(reply)).toBeInViewport({ ratio: 1 });
  await page.close();
});

test("a message sent meanwhile waits, comes back, and starts nothing after a stop", async ({ page }) => {
  await startChat(page, "One approval, and I wait");
  await expect(page.getByRole("button", { name: "Allow", exact: true })).toBeVisible();
  await box(page).fill("And in blue");
  await box(page).press("Enter");
  await expect(page.getByText("Goes next, after you answer.")).toBeVisible();
  await page.getByRole("button", { name: "Do not send" }).click();
  await expect(page.getByText("Goes next, after you answer.")).toHaveCount(0);
  await expect(box(page)).toHaveValue("And in blue");
  await box(page).press("Enter");
  await expect(page.getByText("Goes next, after you answer.")).toBeVisible();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByText("You stopped it.")).toBeVisible();
  await expect(page.getByText("Not sent yet.", { exact: false })).toBeVisible();
  await expect(page.getByText(reply)).toHaveCount(0);
  await page.getByRole("button", { name: "Send now" }).click();
  await expect(page.getByText(reply)).toBeVisible();
  await expect(page.getByText("Not sent yet.", { exact: false })).toHaveCount(0);
});

test("a failure can be tried again", async ({ page }) => {
  await startChat(page, "First things first");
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
  await expect(page.getByText("It goes out when Agent Hub answers.")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(reply)).toBeVisible();
  await page.getByRole("link", { name: "Open photo of a knot.txt" }).click();
  await expect(page.getByText("knot", { exact: true })).toBeVisible();
});

test("the first message of a new chat comes back to the box while the computer is away", async ({
  page,
  context,
}) => {
  await openAgent(page);
  await page.getByRole("button", { name: "New chat" }).click();
  await box(page).fill("A first thought");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByRole("button", { name: "Do not send" }).click();
  await expect(box(page)).toHaveValue("A first thought");
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "How can I help you?" })).toBeVisible();
  await box(page).fill("");
});

test("a message to a chat that was deleted meanwhile can go in a new one", async ({ page, context }) => {
  await startChat(page, "Soon gone");
  await expect(page.getByText(reply)).toBeVisible();
  const id = page.url().split("/").at(-1) ?? "";
  await context.setOffline(true);
  await box(page).fill("Still here?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("button", { name: "Do not send" })).toBeVisible();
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

test("a skill goes in the box with the text and the file, and the person sends it", async ({ page }) => {
  await openAgent(page);
  await page.getByRole("button", { name: "New chat" }).click();
  await box(page).fill("Only the red ones");
  await page
    .getByRole("group", { name: "Things it can do" })
    .getByRole("button", { name: "Price list" })
    .click();
  await expect(page.getByRole("button", { name: "Take out Price list" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "How can I help you?" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Take out Price list" })).toBeVisible();
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(reply)).toBeVisible();
  await expect(page.locator(".chats-said__bubble")).toContainText("Price list");
  await expect(page.locator(".chats-said__bubble")).toContainText("Only the red ones");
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

test("My agents says that an agent waits for an answer", async ({ page }) => {
  await startChat(page, "Now I need an approval");
  await expect(page.getByRole("button", { name: "Allow", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "My agents" }).click();
  const tile = page.getByRole("button", { name: new RegExp(`^(New messages )?${agent}`) });
  await expect(tile).toContainText("Needs your answer");
  await expect(page.getByRole("button", { name: /^Invoices/ })).toContainText("No chats yet");
  await page.goBack();
  await page.getByRole("button", { name: "Do not allow" }).click();
  await expect(page.getByText(reply)).toBeVisible();
});

test("a file and the Chat tab go back to the chat that was open", async ({ page }) => {
  await openAgent(page, "Class helper");
  await page.getByRole("link", { name: /^A Roman adventure/ }).click();
  await page.getByRole("link", { name: "Open A day in Rome.pdf" }).click();
  await expect(page.getByRole("heading", { name: "A day in Rome.pdf" })).toBeVisible();
  await page.reload();
  await page.getByRole("link", { name: "Back to the chat" }).click();
  await expect(page.getByText("25 minutes")).toBeVisible();
  await page.getByRole("link", { name: "Open A day in Rome.pdf" }).click();
  await page.reload();
  await page.getByRole("tab", { name: "Chat" }).click();
  await expect(page.getByText("25 minutes")).toBeVisible();
});

test("an answer copies as plain text", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openAgent(page, "Class helper");
  await page.getByRole("link", { name: /^Correct the unit 3 exam/ }).click();
  await page.getByRole("button", { name: "Copy the answer" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("The average is 7.4.");
  expect(copied).toContain("Bela\t6\t");
});

test("with many chats, a search finds a word that somebody said", async ({ page }) => {
  await openAgent(page, "Gym routines");
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  const id = page.url().split("/").at(-2) ?? "";
  const at = (index: number): string => `/api/chats/search-chat-${String(index)}`;
  for (let index = 0; index < 9; index += 1)
    await page.request.post(`${at(index)}/messages`, {
      data: { id: `search-message-${String(index)}`, text: `Routine ${String(index)}`, newChatFor: id },
    });
  await page.getByRole("searchbox").fill("upper BODY");
  await expect(page.getByRole("link", { name: /^Plan of week 12/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Routine/ })).toHaveCount(0);
  await page.getByRole("searchbox").fill("bicycle");
  await expect(page.getByText("No chat with these words.")).toBeVisible();
  for (let index = 0; index < 9; index += 1) await page.request.delete(at(index));
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Plan of week 12/ })).toBeVisible();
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
  const chat = page.url();
  await page.getByRole("link", { name: "Choose another AI" }).click();
  await expect(page.getByRole("group", { name: "Its AI" })).toBeInViewport();
  await page.getByRole("link", { name: "Back to the chat" }).click();
  await expect(page).toHaveURL(chat);
  await startChat(page, "No credit");
  await expect(
    page.getByRole("heading", { name: "The account of this AI has no credit left" }),
  ).toBeVisible();
});

test("a first message that was refused never says that the chat was deleted, and goes back to the box", async ({
  page,
}) => {
  await page.route("**/api/chats/*/messages", (route) =>
    route.fulfill({ status: 400, json: { error: "no" } }),
  );
  await startChat(page, "A blue bracelet");
  await expect(page.getByText("This was not sent.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.getByRole("button", { name: "Do not send" }).click();
  await expect(box(page)).toHaveValue("A blue bracelet");
});

test("the person picks the intelligence, and the chat keeps it", async ({ page }) => {
  await page.goto("/chat/new");
  const level = page.getByRole("combobox", { name: "Intelligence" });
  await expect(level).toHaveText("Normal");
  await level.click();
  await expect(page.getByRole("option", { name: "Maximum" })).toHaveAccessibleDescription(/uses much more/);
  await page.getByRole("option", { name: "Basic" }).click();
  const box = page.getByRole("textbox", { name: "Ask anything…" });
  await box.fill("Say hello in French");
  const sent = page.waitForRequest((request) => request.url().endsWith("/messages"));
  await box.press("Enter");
  expect((await sent).postDataJSON()).toMatchObject({ level: "basic" });
  await expect(page.getByRole("button", { name: "Rename" })).toBeVisible();
  await expect(level).toHaveText("Basic");
  await page.reload();
  await expect(level).toHaveText("Basic");
  // A new chat starts with the usual one.
  await page.goto("/chat/new");
  await expect(level).toHaveText("Normal");
});
