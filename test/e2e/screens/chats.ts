import type { Page } from "@playwright/test";
import { messages as createMessages } from "../../../src/web/features/agents/create/messages.ts";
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

const pickLevel = async (page: Page): Promise<void> => {
  await page.locator(".chats-level [role=combobox]").click();
  await page.locator(".chats-level [role=option]").first().waitFor();
};

const firstNames = [
  "My plants",
  "My books",
  "My bread",
  "My songs",
  "My garden",
  "My photos",
  "My trips",
  "My films",
];
let shown = 0;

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
    name: "chat-level",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      await openChat(page, /^A Roman adventure/);
      await pickLevel(page);
    },
  },
  {
    // The chat of a new agent, with its first message ready. It makes an agent, and removes it after.
    name: "chat-first",
    path: "/agents/new",
    prepare: async (page: Page): Promise<void> => {
      const t = await wordsOf(page, messages);
      const c = await wordsOf(page, createMessages);
      await page.locator(".agents-create__idea").nth(3).click();
      // The folder of the agent of the picture before stays, so each picture needs a new name.
      await page.getByLabel(c("name")).fill(firstNames[shown % firstNames.length] ?? "");
      shown += 1;
      await page.getByRole("button", { name: c("next") }).click();
      await page.getByRole("button", { name: c("createButton") }).click();
      await page.getByText(t("firstText")).waitFor();
    },
    after: async (page: Page): Promise<void> => {
      const { origin, pathname } = new URL(page.url());
      await page.request.delete(`${origin}/api/agents/${pathname.split("/")[2] ?? ""}`);
    },
  },
  {
    // A skill in the box, before the person sends it.
    name: "chat-skill",
    path: "/",
    prepare: async (page: Page): Promise<void> => {
      const t = await openClassHelper(page);
      await page.getByRole("button", { name: t("newChat") }).click();
      await page.locator(".chats-skills__item").first().click();
      await page.locator(".chats-composer__file").waitFor();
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
    // A message that waits after a stop.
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
