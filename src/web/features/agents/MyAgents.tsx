import type { ReactNode } from "react";
import type { AgentEntry } from "../../../shared/agents.ts";
import { useAgentBadge, useBadgesKnown } from "../../app/agents-context.tsx";
import { HelpLink } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { useNoAnswer } from "../../app/no-answer.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { Link, useRouter } from "../../app/router.tsx";
import { AgentTile, Button, EmptyState, Icon, NewAgentTile, Spinner } from "../../app/ui/index.ts";
import type { AgentsState } from "./data.ts";
import { activityText } from "./format.ts";
import { messages } from "./messages.ts";
import { agentPath } from "./paths.ts";
import { tileStatus } from "./status.ts";

function Tile({ entry }: { readonly entry: AgentEntry }): ReactNode {
  const t = useT(messages);
  const { language } = usePreferences();
  const { navigate } = useRouter();
  const badge = useAgentBadge(entry.agent.id);
  const shown = tileStatus(entry.warnings, badge, useBadgesKnown());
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
                ? t("statusNew")
                : "";
  const missing = shown.kind === "missing";
  return (
    <AgentTile
      name={entry.agent.name}
      color={entry.agent.color}
      icon={entry.agent.icon}
      status={status}
      working={badge.working && !missing}
      unread={badge.unread > 0}
      onClick={() => {
        navigate(agentPath(entry.agent.id));
      }}
    />
  );
}

// "My agents": a tile for each agent, then a tile to create one and a tile to add a folder.
export function MyAgents({ state }: { readonly state: AgentsState }): ReactNode {
  const t = useT(messages);
  const noAnswer = useNoAnswer();
  const { navigate } = useRouter();
  const create = (): void => {
    navigate("/agents/new");
  };
  const add = (): void => {
    navigate("/agents/add");
  };
  let body: ReactNode;
  if (state.agents === undefined && state.error !== null) {
    body = (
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
    );
  } else if (state.agents === undefined) {
    body = <Spinner />;
  } else if (state.agents.length === 0) {
    body = (
      <>
        <EmptyState
          icon="bot"
          title={t("emptyTitle")}
          text={t("emptyText")}
          actions={
            <>
              <Button icon="plus" onClick={create}>
                {t("create")}
              </Button>
              <Button variant="secondary" icon="folder-open" onClick={add}>
                {t("add")}
              </Button>
            </>
          }
        />
        <HelpLink topic="agent" />
      </>
    );
  } else {
    body = (
      <div className="agents-grid">
        {state.agents.map((entry) => (
          <Tile key={entry.agent.id} entry={entry} />
        ))}
        <NewAgentTile label={t("create")} onClick={create} />
        <NewAgentTile label={t("add")} icon="folder-open" onClick={add} />
      </div>
    );
  }
  return (
    <section className="page">
      <div className="agents-head">
        <h1 className="page__title">{t("title")}</h1>
        <Link to="/connect" className="ui-button ui-button--secondary ui-button--sm">
          <Icon name="smartphone" size={18} />
          <span className="ui-button__text">{t("openElsewhere")}</span>
        </Link>
      </div>
      {body}
    </section>
  );
}
