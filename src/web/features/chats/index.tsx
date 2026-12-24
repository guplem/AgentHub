import { useMemo } from "react";
import { directId, type Agent } from "../../../shared/agents.ts";
import { useAgentBadge } from "../../app/agents-context.tsx";
import type { AgentBadge, WebFeature } from "../../app/feature.ts";
import { translate, languages, type Language } from "../../app/i18n/define.ts";
import { text } from "../../app/i18n/index.ts";
import { directPath } from "../agents/index.tsx";
import { ChatSide } from "./ChatList.tsx";
import { ChatTab, resume } from "./ChatTab.tsx";
import { DirectPage } from "./DirectPage.tsx";
import "./styles/index.css";
import { useChatList, useOutboxConnection } from "./data.ts";
import { drafts, emptyDraft, newChatDraft } from "./drafts.ts";
import { messages } from "./messages.ts";
import { chatPath, chatTabId } from "./paths.ts";
import { badgesOf } from "./view.ts";

function useBadges(): Readonly<Record<string, AgentBadge>> | null {
  useOutboxConnection();
  const { chats } = useChatList();
  return useMemo(() => (chats === undefined ? null : badgesOf(chats)), [chats]);
}

// Prepares a new chat of an agent with a text that the person has not sent, such as one that the
// agent's panel offers. Gives the address to open. A text that the person left there stays.
export function prepareChat(agentId: string, text: string): string {
  drafts().add(newChatDraft(agentId), { ...emptyDraft, text, prepared: "ready" });
  return chatPath(agentId, "new");
}

// The same with a text whose last sentence the person finishes.
function openChat(agentId: string, text: string): string {
  drafts().add(newChatDraft(agentId), { ...emptyDraft, text, prepared: "open" });
  return chatPath(agentId, "new");
}

// A new agent opens a new chat with a message that asks the agent to finish itself. The person may
// change it before they send it.
function afterCreate(agent: Agent, purpose: string): string {
  const shown = document.documentElement.lang as Language;
  const language = languages.includes(shown) ? shown : "en";
  const wish = purpose.trim();
  const finish = [
    // The chat takes its name from the first sentence.
    translate(messages, language, "finishAgent"),
    ...(wish === "" ? [] : [translate(messages, language, "finishAgentPurpose", { purpose: wish })]),
  ];
  // A ready-made agent is complete, and brings its own first message.
  const text = agent.firstMessage ?? finish.join("\n\n");
  drafts().keep(newChatDraft(agent.id), { ...emptyDraft, text, prepared: "first" });
  return chatPath(agent.id, "new");
}

// The chats of each agent: a tab of the agent page and the list at its side. The page "Chat" has the
// chats with the AI and no agent.
export const feature: WebFeature = {
  id: "chats",
  path: directPath,
  Page: DirectPage,
  nav: {
    label: text(messages, "tab"),
    icon: "message",
    order: 10,
    useCount: () => useAgentBadge(directId).unread,
  },
  agent: {
    tabs: [
      { id: chatTabId, label: text(messages, "tab"), icon: "message", order: 10, resume, Panel: ChatTab },
    ],
    side: [{ id: "chats", order: 10, Panel: ChatSide }],
    useBadges,
    afterCreate,
    openChat,
  },
};
