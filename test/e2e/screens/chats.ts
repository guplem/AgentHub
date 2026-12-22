import type { Page } from "@playwright/test";
import type { Screen } from "../screen.ts";

const openClassHelper = async (page: Page): Promise<void> => {
  await page.getByRole("button", { name: /^(New messages )?Class helper/ }).click();
  // This agent opens on its panel.
  await page.getByRole("tab", { name: "Chat" }).click();
  await page.getByRole("link", { name: /^A Roman adventure/ }).waitFor();
};
const openChat = async (page: Page, name: RegExp): Promise<void> => {
  await openClassHelper(page);
  await page.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "Rename" }).waitFor();
};
const writeNew = async (page: Page, text: string): Promise<void> => {
  await openClassHelper(page);
  await page.getByRole("button", { name: "New chat" }).click();
  await page.getByRole("textbox", { name: "Write to your agent" }).fill(text);
  await page.getByRole("button", { name: "Send" }).click();
};
const deleteChat = async (page: Page): Promise<void> => {
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
};

export const screens: readonly Screen[] = [
  { name: "chat-list", path: "/", prepare: openClassHelper },
  {
    name: "chat-new",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await openClassHelper(page);
      await page.getByRole("button", { name: "New chat" }).click();
      await page.getByRole("heading", { name: "How can I help you?" }).waitFor();
    },
  },
  {
    name: "chat-answer",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await openChat(page, /^A Roman adventure/);
      await page.getByText("25 minutes").waitFor();
    },
  },
  {
    name: "chat-steps",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await openChat(page, /^A Roman adventure/);
      await page.getByText("3 steps").click();
      await page.getByText("Reads memory/topics.md").waitFor();
    },
  },
  {
    name: "chat-failure",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await openChat(page, /^Letter for the parents/);
      await page.getByRole("button", { name: "Try again" }).waitFor();
    },
  },
  {
    name: "chat-approval",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await writeNew(page, "Save the exam in my Documents (this shows an approval)");
      await page.getByRole("button", { name: "Allow", exact: true }).waitFor();
    },
    after: deleteChat,
  },
  {
    name: "chat-question",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await writeNew(page, "Make an exercise, and ask me a question first");
      await page.getByRole("radio", { name: /Short/ }).check();
    },
    after: deleteChat,
  },
  ...["limit", "credit"].map((word): Screen => ({
    name: `chat-${word}`,
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await writeNew(page, `Prepare the fractions test (this shows the ${word})`);
      await page.getByRole("button", { name: "Try again" }).waitFor();
    },
    after: deleteChat,
  })),
  {
    name: "chat-delete",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await openChat(page, /^Ideas for the spring trip/);
      await page.getByRole("button", { name: "Delete" }).click();
      await page.getByRole("dialog").waitFor();
    },
  },
];
