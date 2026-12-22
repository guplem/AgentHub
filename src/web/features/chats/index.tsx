import { useEffect, useMemo, type ReactNode } from "react";
import type { Agent } from "../../../shared/agents.ts";
import type { AgentBadge, AgentViewProps, WebFeature } from "../../app/feature.ts";
import { translate, languages, type Language } from "../../app/i18n/define.ts";
import { text } from "../../app/i18n/index.ts";
import { ChatList, ChatSide } from "./ChatList.tsx";
import "./styles/index.css";
import { useChatList, useOutboxConnection } from "./data.ts";
import { drafts, emptyDraft, newChatDraft } from "./drafts.ts";
import { messages } from "./messages.ts";
import { chatPath, chatTabId, readChatRoute } from "./paths.ts";
import { ChatRoom, NewRoom } from "./Room.tsx";
import { badgesOf } from "./view.ts";

// The chat that each agent showed last, so the tab goes back to it from the files.
// It lives as long as the browser's tab, also across a reload.
const lastOpenKey = (agentId: string): string => `agenthub.last-chat.${agentId}`;
function keepLastOpen(agentId: string, id: string | null): void {
  try {
    if (id === null) sessionStorage.removeItem(lastOpenKey(agentId));
    else sessionStorage.setItem(lastOpenKey(agentId), id);
  } catch {
    // The browser gives no storage: the tab opens at its start.
  }
}
function resume(agentId: string): string {
  try {
    const id = sessionStorage.getItem(lastOpenKey(agentId));
    return id === null ? "" : `/${encodeURIComponent(id)}`;
  } catch {
    return "";
  }
}

// The chat tab. With no chat chosen, a wide screen offers a new one (the list is at the side), and a
// phone shows the list.
function ChatTab({ agent, layout, rest }: AgentViewProps): ReactNode {
  const route = readChatRoute(rest);
  const open = route.kind === "chat" ? route.id : null;
  useEffect(() => {
    keepLastOpen(agent.id, open);
  }, [agent.id, open]);
  if (route.kind === "chat") return <ChatRoom key={route.id} agent={agent} layout={layout} id={route.id} />;
  if (route.kind === "new") return <NewRoom key="new" agent={agent} layout={layout} />;
  return (
    <>
      <div className="chats-phone">
        <ChatList agent={agent} />
      </div>
      <div className="chats-wide">
        <NewRoom key="new" agent={agent} layout={layout} />
      </div>
    </>
  );
}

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

// The chats of each agent: the first tab of the agent page, and the list at its side.
export const feature: WebFeature = {
  id: "chats",
  agent: {
    tabs: [
      { id: chatTabId, label: text(messages, "tab"), icon: "message", order: 10, resume, Panel: ChatTab },
    ],
    side: [{ id: "chats", order: 10, Panel: ChatSide }],
    useBadges,
    afterCreate,
  },
};
