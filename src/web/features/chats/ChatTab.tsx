import { useEffect, type ReactNode } from "react";
import type { AgentViewProps } from "../../app/feature.ts";
import { ChatList } from "./ChatList.tsx";
import { readChatRoute } from "./paths.ts";
import { ChatRoom, NewRoom } from "./Room.tsx";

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
export function resume(agentId: string): string {
  try {
    const id = sessionStorage.getItem(lastOpenKey(agentId));
    return id === null ? "" : `/${encodeURIComponent(id)}`;
  } catch {
    return "";
  }
}

// The chat tab. With no chat chosen, a wide screen offers a new one (the list is at the side), and a
// phone shows the list.
export function ChatTab({ agent, layout, rest }: AgentViewProps): ReactNode {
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
