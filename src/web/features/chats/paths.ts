import { agentPath } from "../agents/index.tsx";

// The addresses of the chats of an agent: "/agents/<id>/chat" (the list), "/chat/new", "/chat/<chat id>".
export const chatTabId = "chat";

export function chatPath(agentId: string, chat?: string): string {
  const base = agentPath(agentId, chatTabId);
  return chat === undefined ? base : `${base}/${encodeURIComponent(chat)}`;
}

export type ChatRoute =
  { readonly kind: "list" } | { readonly kind: "new" } | { readonly kind: "chat"; readonly id: string };

// Reads the address after the tab.
export function readChatRoute(rest: string): ChatRoute {
  const part = rest.split("/")[1] ?? "";
  if (part === "") return { kind: "list" };
  if (part === "new") return { kind: "new" };
  try {
    return { kind: "chat", id: decodeURIComponent(part) };
  } catch {
    return { kind: "list" };
  }
}
