// The words of a notification about a chat, in every language: each device reads its own.
import { directId, type Agent } from "../../../shared/agents.ts";
import type { ChatSummary } from "../../../shared/chats.ts";
import type { PushMessage } from "../../../shared/remote.ts";
import { defineMessages, languages, translate } from "../../platform/texts.ts";
import type { NewsKind } from "./deps.ts";

const messages = defineMessages({
  en: {
    finished: "It has answered: {title}",
    "needs-you": "It needs you: {title}",
    failed: "It could not finish: {title}",
  },
  es: {
    finished: "Ha respondido: {title}",
    "needs-you": "Te necesita: {title}",
    failed: "No ha podido terminar: {title}",
  },
  ca: {
    finished: "Ha respost: {title}",
    "needs-you": "Et necessita: {title}",
    failed: "No ha pogut acabar: {title}",
  },
});

export function chatNotice(agent: Agent, chat: ChatSummary, kind: NewsKind): PushMessage {
  const texts = Object.fromEntries(
    languages.map((language) => [
      language,
      { title: agent.name, body: translate(messages, language, kind, { title: chat.title }) },
    ]),
  ) as PushMessage["texts"];
  const place = agent.id === directId ? "" : `/agents/${encodeURIComponent(agent.id)}`;
  return {
    url: `${place}/chat/${encodeURIComponent(chat.id)}`,
    tag: `chat-${chat.id}`,
    texts,
  };
}
