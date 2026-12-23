// The addresses of the agents screens.
import { directId } from "../../../shared/agents.ts";

const chatTab = "chat";
// The chats with no agent have the page "/chat", which holds what an agent has in tabs.
export const directPath = "/chat";
export const agentPath = (id: string, tab?: string): string =>
  id === directId
    ? `${directPath}${tab === undefined || tab === chatTab ? "" : `/${tab}`}`
    : `/agents/${encodeURIComponent(id)}${tab === undefined ? "" : `/${tab}`}`;

// The settings of an agent, at its AI.
export const aiAnchor = "ai";
export const agentAiPath = (id: string): string =>
  id === directId ? "/settings/engines" : `${agentPath(id, "settings")}#${aiAnchor}`;

export type AgentsRoute =
  | { readonly kind: "list" }
  | { readonly kind: "create" }
  | { readonly kind: "add" }
  | { readonly kind: "agent"; readonly id: string; readonly tab: string | null; readonly rest: string }
  | { readonly kind: "settings"; readonly id: string }
  | { readonly kind: "unknown" };

// Reads the address after "/agents" ("/" also for the root of the app): "/", "/new", "/add", "/<id>",
// "/<id>/settings", "/<id>/<tab>/<rest>".
export function readAgentsRoute(rest: string): AgentsRoute {
  if (rest === "/") return { kind: "list" };
  const parts = rest.split("/").slice(1);
  const [first = "", second, ...more] = parts;
  if (parts.length === 1 && first === "new") return { kind: "create" };
  if (parts.length === 1 && first === "add") return { kind: "add" };
  let id: string;
  try {
    id = decodeURIComponent(first);
  } catch {
    return { kind: "unknown" };
  }
  if (id === "") return { kind: "unknown" };
  if (second === undefined || second === "") return { kind: "agent", id, tab: null, rest: "/" };
  if (second === "settings" && more.length === 0) return { kind: "settings", id };
  return { kind: "agent", id, tab: second, rest: more.length === 0 ? "/" : `/${more.join("/")}` };
}
