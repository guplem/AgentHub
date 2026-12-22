import { useEffect, useState, type ReactNode } from "react";
import type { SetupAgent } from "../../../shared/setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { Card, Disclosure, Icon, Spinner, StepTitle, type IconName } from "../../app/ui/index.ts";
import { AddFolder, CreateAgent, useAgents } from "../agents/index.tsx";
import { RestoreAgent } from "../backups/index.tsx";
import { messages } from "./messages.ts";
import { Ask, GoOn, LoadFailed, NotNow, Quiet, type PartProps } from "./parts.tsx";

const otherWays = [
  { id: "added", icon: "folder-open", title: "agentAdd", text: "agentAddText" },
  { id: "restored", icon: "history", title: "agentRestore", text: "agentRestoreText" },
] as const satisfies readonly { id: SetupAgent["how"]; icon: IconName; title: string; text: string }[];

// Part 3: the first agent. The ideas are the choices. A person who has an agent already, in a folder or
// in a backup, finds the way to it behind one line.
export function AgentPart({ state, act, settle }: PartProps): ReactNode {
  const t = useT(messages);
  const { agents, error, reload } = useAgents();
  const [way, setWay] = useState<SetupAgent["how"] | null>(null);
  // Once the choices show, an agent that arrives from another device does not close them.
  const none = agents?.length === 0;
  useEffect(() => {
    if (none) setWay((before) => before ?? "created");
  }, [none]);
  if (agents === undefined) return error === null ? <Spinner /> : <LoadFailed onRetry={reload} />;
  const got = (how: SetupAgent["how"], id: string, purpose = ""): void => {
    act({ do: "agent", agent: { id, how, purpose } });
    setWay(null);
  };
  const back = (): void => {
    setWay("created");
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
      <Ask good title={title}>
        <p>{mine === undefined ? t("agentHereText") : t("agentGotText")}</p>
        <div className="setup-actions">
          <GoOn
            onPress={() => {
              settle("done");
            }}
          />
          <Quiet onPress={back}>{t("agentMore")}</Quiet>
        </div>
      </Ask>
    );
  }
  if (way === "added")
    return (
      <div className="stack">
        <StepTitle>{t("agentAddTitle")}</StepTitle>
        <AddFolder
          onBack={back}
          onAdded={(agent) => {
            got("added", agent.id);
          }}
        />
      </div>
    );
  if (way === "restored")
    return (
      <RestoreAgent
        onBack={back}
        onRestored={(id) => {
          got("restored", id);
        }}
      />
    );
  return (
    <CreateAgent
      onCreated={(agent, purpose) => {
        got("created", agent.id, purpose);
      }}
      otherWays={
        <>
          <Disclosure label={t("agentHave")}>
            {otherWays.map((each) => (
              <Card
                as="button"
                key={each.id}
                className="setup-choice"
                onClick={() => {
                  setWay(each.id);
                }}
              >
                <span className="setup-mark">
                  <Icon name={each.icon} size={26} />
                </span>
                <span className="setup-choice__words">
                  <strong>{t(each.title)}</strong>
                  <span className="page__note">{t(each.text)}</span>
                </span>
                <Icon name="chevron-right" />
              </Card>
            ))}
          </Disclosure>
          {agents.length > 0 ? (
            <Quiet
              back
              onPress={() => {
                setWay(null);
              }}
            >
              {t("back")}
            </Quiet>
          ) : (
            <NotNow
              onPress={() => {
                settle("skipped");
              }}
            />
          )}
        </>
      }
    />
  );
}
