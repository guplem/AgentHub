import type { Page } from "@playwright/test";
import { messages } from "../../../src/web/features/chats/messages.ts";
import type { Screen } from "../screen.ts";
import { wordsOf, type Words } from "../words.ts";

type ChatWords = Words<keyof (typeof messages)["en"]>;

const openClassHelper = async (page: Page): Promise<ChatWords> => {
  const t = await wordsOf(page, messages);
  await page.locator(".ui-agent-tile", { hasText: "Class helper" }).click();
  // This agent opens on its panel.
  await page.getByRole("tab", { name: t("tab") }).click();
  await page.getByRole("link", { name: /^A Roman adventure/ }).waitFor();
  return t;
};
const openChat = async (page: Page, name: RegExp): Promise<ChatWords> => {
  const t = await openClassHelper(page);
  await page.getByRole("link", { name }).click();
  await page.getByRole("button", { name: t("rename") }).waitFor();
  return t;
};
const writeNew = async (page: Page, text: string): Promise<ChatWords> => {
  const t = await openClassHelper(page);
  await page.getByRole("button", { name: t("newChat") }).click();
  await page.getByRole("textbox", { name: t("placeholder") }).fill(text);
  await page.getByRole("button", { name: t("send") }).click();
  return t;
};
const deleteChat = async (page: Page): Promise<void> => {
  const t = await wordsOf(page, messages);
  await page.getByRole("button", { name: t("delete") }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: t("delete") })
    .click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
};

export const screens: readonly Screen[] = [
  {
    name: "chat-list",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await openClassHelper(page);
    },
  },
  {
    name: "chat-new",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      const t = await openClassHelper(page);
      await page.getByRole("button", { name: t("newChat") }).click();
      await page.getByRole("heading", { name: t("helloTitle") }).waitFor();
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
      const t = await openChat(page, /^A Roman adventure/);
      await page.getByText(t("steps", { count: 3 })).click();
      await page.getByText("memory/topics.md").waitFor();
    },
  },
  {
    name: "chat-failure",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      const t = await openChat(page, /^Letter for the parents/);
      await page.getByRole("button", { name: t("tryAgain") }).waitFor();
    },
  },
  {
    name: "chat-approval",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      const t = await writeNew(page, "Save the exam in my Documents, with my approval");
      await page.getByRole("button", { name: t("allow"), exact: true }).waitFor();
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
      const t = await writeNew(page, `Prepare the fractions test (this shows the ${word})`);
      await page.getByRole("button", { name: t("tryAgain") }).waitFor();
    },
    after: deleteChat,
  })),
  {
    // A message that waits after a stop, with a skill ready in the box.
    name: "chat-stopped",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      const t = await writeNew(page, "Save the exam in my Documents, with my approval");
      await page.getByRole("button", { name: t("allow"), exact: true }).waitFor();
      await page.locator(".chats-composer textarea").fill("And make a shorter one for Bela");
      await page.getByRole("button", { name: t("send") }).click();
      await page.getByText(t("queuedAsk")).waitFor();
      await page.getByRole("button", { name: t("stop") }).click();
      await page.getByRole("button", { name: t("sendNow") }).waitFor();
      await page.locator(".chats-skills__item").first().click();
    },
    after: deleteChat,
  },
  {
    name: "chat-delete",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      const t = await openChat(page, /^Ideas for the spring trip/);
      await page.getByRole("button", { name: t("delete") }).click();
      await page.getByRole("dialog").waitFor();
    },
  },
];
