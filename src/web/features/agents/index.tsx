import type { ReactNode } from "react";
import { totalUnread } from "../../app/agent-badges.ts";
import { useAgentBadges } from "../../app/agents-context.tsx";
import type { PageProps, WebFeature } from "../../app/feature.ts";
import { text } from "../../app/i18n/index.ts";
import { AgentPage } from "./AgentPage.tsx";
import "./agents.css";
import { AddPage } from "./create/AddPage.tsx";
import { CreatePage } from "./create/CreatePage.tsx";
import { useAgents } from "./data.ts";
import { messages } from "./messages.ts";
import { MyAgents } from "./MyAgents.tsx";
import { readAgentsRoute } from "./paths.ts";

export { agentAccent } from "./AgentPage.tsx";
export { AddFolder } from "./create/AddPage.tsx";
export { CreateAgent } from "./create/CreatePage.tsx";
export { useAgentDetail, useAgents } from "./data.ts";
export { activityText } from "./format.ts";
export { FileView } from "./files/FileView.tsx";
export { fileIcon, filePath, readFilesRoute } from "./files/logic.ts";
export { useShownName } from "./files/use-shown-name.ts";
export { agentAiPath, agentPath, directPath } from "./paths.ts";
export { Permissions } from "./Permissions.tsx";

function AgentsPage({ rest }: PageProps): ReactNode {
  const route = readAgentsRoute(rest);
  const state = useAgents();
  switch (route.kind) {
    case "list":
    case "unknown":
      return <MyAgents state={state} />;
    case "create":
      return <CreatePage />;
    case "add":
      return <AddPage />;
    case "agent":
      return <AgentPage key={route.id} id={route.id} tab={route.tab} rest={route.rest} settings={false} />;
    case "settings":
      return <AgentPage key={route.id} id={route.id} tab={null} rest="/" settings />;
  }
}

function useUnreadCount(): number {
  return totalUnread(useAgentBadges());
}

// "My agents", one agent with its tabs, its settings, and the ways to create or add an agent.
// Other features add tabs, side lists and badges through their own `agent` field (`app/feature.ts`).
export const feature: WebFeature = {
  id: "agents",
  path: "/",
  paths: ["/agents"],
  Page: AgentsPage,
  ownHeader: (rest) => ["agent", "settings"].includes(readAgentsRoute(rest).kind),
  nav: { label: text(messages, "nav"), icon: "grid", order: 0, useCount: useUnreadCount },
};
