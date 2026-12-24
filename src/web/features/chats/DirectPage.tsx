import type { ReactNode } from "react";
import { directId, type Agent, type AgentDetail } from "../../../shared/agents.ts";
import type { PageProps } from "../../app/feature.ts";
import { HomeNews, WithHome } from "../../app/HomeLink.tsx";
import { useT } from "../../app/i18n/index.ts";
import { useNoAnswer } from "../../app/no-answer.ts";
import { Link, useRouter } from "../../app/router.tsx";
import { Button, Card, EmptyState, Icon, Loading, Rows } from "../../app/ui/index.ts";
import {
  agentAccent,
  agentPath,
  directPath,
  FileView,
  Permissions,
  readFilesRoute,
  useAgentDetail,
} from "../agents/index.tsx";
import { EnginesRow } from "../engines/index.tsx";
import { ChatSide } from "./ChatList.tsx";
import { messages } from "./messages.ts";
import { ChatTab } from "./ChatTab.tsx";

function Back({ to, children }: { readonly to: string; readonly children: ReactNode }): ReactNode {
  return (
    <Link to={to} className="page__back">
      <Icon name="chevron-left" size={18} />
      {children}
    </Link>
  );
}

// What the person allowed for good, and the way to the AI that answers.
function DirectSettings({ agent }: { readonly agent: Agent }): ReactNode {
  const t = useT(messages);
  return (
    <section className="page">
      <Back to={directPath}>{t("tab")}</Back>
      <h1 className="page__title">{t("directSettings")}</h1>
      <Rows>
        <EnginesRow alert={false} broken={null} />
      </Rows>
      <Card>
        <Permissions agent={agent} />
      </Card>
    </section>
  );
}

function Direct({ detail, rest }: PageProps & { readonly detail: AgentDetail }): ReactNode {
  const t = useT(messages);
  const { from } = useRouter();
  const { layout } = detail;
  // Cards such as "The AI has a question for you" name who asks.
  const agent = { ...detail.agent, name: t("directName") };
  if (rest === "/settings") return <DirectSettings agent={agent} />;
  const file = readFilesRoute(rest.replace(/^\/files/, ""));
  if (rest.startsWith("/files/") && file.kind === "file")
    return (
      <section className="page">
        <Back to={from ?? directPath}>{t("back")}</Back>
        <FileView key={file.path} agent={agent} layout={layout} path={file.path} />
      </section>
    );
  return (
    <div className="agent-page" style={agentAccent(agent.color)}>
      <aside className="agent-page__side">
        <div className="agent-page__who">
          <Link to="/" className="agent-page__back">
            <Icon name="chevron-left" size={18} />
            <span className="agent-page__back-text">{t("directToHome")}</span>
            <HomeNews open={directId} />
          </Link>
          <h1 className="agent-page__name chats-direct__title">{t("tab")}</h1>
          <Link
            to={agentPath(directId, "settings")}
            className="agent-page__settings press"
            aria-label={t("directSettings")}
            title={t("directSettings")}
          >
            <Icon name="settings" />
          </Link>
        </div>
        <ChatSide agent={agent} layout={layout} rest="/" />
      </aside>
      <div className="agent-page__main">
        <div className="agent-page__panel">
          <ChatTab agent={agent} layout={layout} rest={rest.startsWith("/files") ? "/" : rest} />
        </div>
      </div>
    </div>
  );
}

// The chats with the AI and no agent: the page of an agent with only its chats.
export function DirectPage({ rest }: PageProps): ReactNode {
  const t = useT(messages);
  const noAnswer = useNoAnswer();
  const { detail, error, reload } = useAgentDetail(directId);
  if (detail !== undefined) return <Direct detail={detail} rest={rest} />;
  if (error === null)
    return (
      <WithHome>
        <Loading what="chats" />
      </WithHome>
    );
  return (
    <WithHome>
      <EmptyState
        icon="wifi-off"
        title={t("listError")}
        text={noAnswer}
        actions={
          <Button variant="secondary" icon="refresh" onClick={reload}>
            {t("tryAgain")}
          </Button>
        }
      />
    </WithHome>
  );
}
