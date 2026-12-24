import type { ReactNode } from "react";
import type { AgentColor } from "../../../shared/agent-colors.ts";
import { directId, type AgentWarning } from "../../../shared/agents.ts";
import { useAgentBadge, useBadgesKnown } from "../../app/agents-context.tsx";
import { HelpLink } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { useNoAnswer } from "../../app/no-answer.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { useRouter } from "../../app/router.tsx";
import { AgentTile, Button, EmptyState, Loading, NewAgentTile, type IconName } from "../../app/ui/index.ts";
import type { AgentsState } from "./data.ts";
import { activityText } from "./format.ts";
import { messages } from "./messages.ts";
import { agentPath, directPath } from "./paths.ts";
import { tileStatus } from "./status.ts";

function Tile({
  id,
  name,
  color,
  icon,
  warnings = [],
  to,
  noChats,
}: {
  readonly id: string;
  readonly name: string;
  readonly color: AgentColor;
  readonly icon: IconName;
  readonly warnings?: readonly AgentWarning[];
  readonly to: string;
  // The line while it has no chats.
  readonly noChats: string;
}): ReactNode {
  const t = useT(messages);
  const { language } = usePreferences();
  const { navigate } = useRouter();
  const badge = useAgentBadge(id);
  const shown = tileStatus(warnings, badge, useBadgesKnown());
  const status =
    shown.kind === "missing"
      ? t("statusMissing")
      : shown.kind === "unread"
        ? t("statusUnread", { count: shown.count })
        : shown.kind === "needs-you"
          ? t("statusNeedsYou")
          : shown.kind === "working"
            ? t("statusWorking")
            : shown.kind === "activity"
              ? activityText(shown.at, new Date(), language, { today: t("today"), yesterday: t("yesterday") })
              : shown.kind === "new"
                ? noChats
                : "";
  return (
    <AgentTile
      name={name}
      color={color}
      icon={icon}
      status={status}
      working={badge.working && shown.kind !== "missing"}
      unread={badge.unread > 0}
      onClick={() => {
        navigate(to);
      }}
    />
  );
}

// The home page, in the middle of the window: a chat with no agent, each agent, and the two ways to add
// one.
export function MyAgents({ state }: { readonly state: AgentsState }): ReactNode {
  const t = useT(messages);
  const noAnswer = useNoAnswer();
  const { navigate } = useRouter();
  const { agents } = state;
  if (agents === undefined)
    return (
      <section className="agents-home">
        <h1 className="spoken">{t("title")}</h1>
        {state.error === null ? (
          <Loading what="agents" />
        ) : (
          <EmptyState
            icon="wifi-off"
            title={t("loadError")}
            text={noAnswer}
            actions={
              <Button variant="secondary" icon="refresh" onClick={state.reload}>
                {t("tryAgain")}
              </Button>
            }
          />
        )}
      </section>
    );
  return (
    <section className="agents-home">
      <h1 className="spoken">{t("title")}</h1>
      {agents.length === 0 && <EmptyState icon="bot" title={t("emptyTitle")} text={t("emptyText")} />}
      <div className="agents-grid">
        <Tile
          id={directId}
          name={t("direct")}
          color="teal"
          icon="message"
          to={directPath}
          noChats={t("directNew")}
        />
        {agents.map(({ agent, warnings }) => (
          <Tile
            key={agent.id}
            id={agent.id}
            name={agent.name}
            color={agent.color}
            icon={agent.icon}
            warnings={warnings}
            to={agentPath(agent.id)}
            noChats={t("statusNew")}
          />
        ))}
        <NewAgentTile
          label={t("create")}
          onClick={() => {
            navigate("/agents/new");
          }}
        />
        <NewAgentTile
          label={t("add")}
          icon="folder-open"
          onClick={() => {
            navigate("/agents/add");
          }}
        />
      </div>
      {agents.length === 0 && <HelpLink topic="agent" />}
    </section>
  );
}
