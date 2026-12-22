import { useState, type ReactNode } from "react";
import type { AgentTemplateView } from "../../../shared/agents.ts";
import type { SetupAgent } from "../../../shared/setup.ts";
import { HelpLink } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Button, Card, Icon, type IconName } from "../../app/ui/index.ts";
import { AddFolder, CreateAgent, SuggestedAgent, useAgents } from "../agents/index.tsx";
import { RestoreAgent } from "../backups/index.tsx";
import { AgentsLoading } from "./AgentsLoading.tsx";
import { messages } from "./messages.ts";
import { Good, type PartProps } from "./parts.tsx";

const ways = [
  { id: "created", icon: "sparkles", title: "agentCreate", text: "agentCreateText" },
  { id: "added", icon: "folder-open", title: "agentAdd", text: "agentAddText" },
  { id: "restored", icon: "history", title: "agentRestore", text: "agentRestoreText" },
] as const satisfies readonly { id: SetupAgent["how"]; icon: IconName; title: string; text: string }[];

// Part 2: a new agent, a folder that is there already, or one from a backup.
export function AgentPart({ state, act, settle }: PartProps): ReactNode {
  const t = useT(messages);
  const { agents, error, reload } = useAgents();
  const [way, setWay] = useState<SetupAgent["how"] | "choose" | null>(null);
  const [template, setTemplate] = useState<AgentTemplateView | null>(null);
  if (agents === undefined) return <AgentsLoading error={error} reload={reload} />;
  const got = (how: SetupAgent["how"], id: string, purpose = ""): void => {
    act({ do: "agent", agent: { id, how, purpose } });
    setWay(null);
  };
  const mine = agents.find(({ agent }) => agent.id === state.agent?.id)?.agent;
  if (way === null && agents.length > 0) {
    const title =
      mine !== undefined
        ? t("agentGotTitle", { name: mine.name })
        : agents.length === 1
          ? t("agentHereOne")
          : t("agentHere", { count: agents.length });
    return (
      <Good title={title} text={mine === undefined ? t("agentHereText") : t("agentGotText")}>
        <Button
          variant="primary"
          onClick={() => {
            settle("done");
          }}
        >
          {t("goOn")}
        </Button>
        <Button
          variant="ghost"
          icon="plus"
          onClick={() => {
            setWay("choose");
          }}
        >
          {t("agentMore")}
        </Button>
      </Good>
    );
  }
  if (way === null || way === "choose")
    return (
      <div className="stack">
        <p>{t("agentText")}</p>
        <div className="setup-choices">
          <SuggestedAgent
            onPick={(picked) => {
              setTemplate(picked);
              setWay("created");
            }}
          />
          {ways.map((each) => (
            <Card
              as="button"
              key={each.id}
              className="setup-choice"
              onClick={() => {
                setTemplate(null);
                setWay(each.id);
              }}
            >
              <span className="setup-choice__icon">
                <Icon name={each.icon} size={26} />
              </span>
              <span className="setup-choice__words">
                <strong>{t(each.title)}</strong>
                <span className="page__note">{t(each.text)}</span>
              </span>
              <Icon name="chevron-right" />
            </Card>
          ))}
        </div>
        <HelpLink topic="agent" />
      </div>
    );
  return (
    <div className="stack">
      <Button
        variant="ghost"
        size="sm"
        icon="chevron-left"
        className="setup-start setup-back"
        onClick={() => {
          setWay("choose");
        }}
      >
        {t("back")}
      </Button>
      {way === "created" && (
        <CreateAgent
          start={template}
          suggest={false}
          onCreated={(agent, purpose) => {
            got("created", agent.id, purpose);
          }}
        />
      )}
      {way === "added" && (
        <AddFolder
          onAdded={(agent) => {
            got("added", agent.id);
          }}
        />
      )}
      {way === "restored" && (
        <RestoreAgent
          onRestored={(id) => {
            got("restored", id);
          }}
        />
      )}
    </div>
  );
}
