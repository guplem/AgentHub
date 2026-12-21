import { useEffect, useState, type ReactNode } from "react";
import { restoreChanged, RestoreStatus, type RestoreBody } from "../../../shared/backups.ts";
import { streamReset } from "../../../shared/events.ts";
import { api } from "../../app/api.ts";
import { useEvent, useEventStream } from "../../app/events.tsx";
import { useT } from "../../app/i18n/index.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { Link } from "../../app/router.tsx";
import { Button, Card, Icon, Progress, Spinner, Steps } from "../../app/ui/index.ts";
import { agentPath } from "../agents/index.tsx";
import { useAgo, useBackups } from "./data.ts";
import { messages } from "./messages.ts";
import { dayText, goBack, noChoices, restoreBody, stepCount, stepOf } from "./restore-flow.ts";
import { restoreMessages } from "./restore-messages.ts";
import { AgentStep, CopyStep, ToStep, WhereStep } from "./RestoreSteps.tsx";
import { errorKey } from "./words.ts";

const stepTitles = { where: "stepWhere", agent: "stepAgent", copy: "stepCopy", to: "stepTo" } as const;

// How a restore goes, and how it ended.
function Outcome({
  status,
  onAgain,
}: {
  readonly status: RestoreStatus;
  readonly onAgain: (fresh: boolean) => void;
}): ReactNode {
  const t = useT(restoreMessages);
  const { name } = status;
  if (status.state === "running")
    return (
      <div className="stack" role="status">
        <h2 className="page__heading">{t("running", { name })}</h2>
        <Progress
          label={t("running", { name })}
          {...(status.total === 0 ? {} : { value: status.done / status.total })}
        />
        {status.total > 0 && (
          <p className="page__note">{t("progress", { done: status.done, total: status.total })}</p>
        )}
        <p className="page__note">{t("runningText")}</p>
      </div>
    );
  const done = status.state === "done";
  return (
    <div className="stack">
      <div className="backups-state" role="status">
        <span className={`backups-state__icon backups-state__icon--${done ? "good" : "bad"}`}>
          <Icon name={done ? "check-circle" : "warning"} size={28} />
        </span>
        <div className="backups-state__text">
          <p className="backups-state__title">
            {done ? t("doneTitle", { name }) : t("failedTitle", { name })}
          </p>
          <p>{status.problem === null ? t("doneText") : t(`problem-${status.problem}`)}</p>
          {!done && status.safetyCopy === null && <p className="page__note">{t("unchanged")}</p>}
        </div>
      </div>
      {status.safetyCopy !== null && (
        <div>
          <p>{done ? t("doneSafety") : t("safetyThere")}</p>
          <p className="backups-place__path">{status.safetyCopy}</p>
        </div>
      )}
      {status.skipped.length > 0 && (
        <div>
          <p>{t("doneSkipped")}</p>
          <ul className="backups-files">
            {status.skipped.slice(0, 20).map((path) => (
              <li key={path}>{path}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="backups-actions">
        {status.agentId !== null && (
          <Link to={agentPath(status.agentId)} className="ui-button ui-button--primary ui-button--md">
            <span className="ui-button__text">{t("openAgent", { name })}</span>
          </Link>
        )}
        <Button
          variant={done ? "secondary" : "primary"}
          onClick={() => {
            onAgain(done);
          }}
        >
          {done ? t("another") : t("retry")}
        </Button>
      </div>
    </div>
  );
}

// "Restore an agent from a backup", one question at a time. It works with no backup set up yet, so it
// also moves agents to a new computer.
export function RestoreAgent(): ReactNode {
  const t = useT(restoreMessages);
  const tBackups = useT(messages);
  const { language } = usePreferences();
  const ago = useAgo();
  const { view } = useBackups();
  const [status, setStatus] = useState<RestoreStatus | null>(null);
  const [choices, setChoices] = useState(noChoices);
  const [error, setError] = useState<string | null>(null);
  const load = (): void => {
    api.get("/api/backups/restore", RestoreStatus).then(setStatus, () => {
      setStatus((before) => before);
    });
  };
  useEffect(load, []);
  useEvent(restoreChanged, setStatus);
  useEventStream((envelope) => {
    if (envelope.type === streamReset.type) load();
  });
  const start = async (to: RestoreBody["to"]): Promise<void> => {
    const body = restoreBody(choices, to);
    if (body === null) return;
    setError(null);
    try {
      setStatus(await api.post("/api/backups/restore", body, RestoreStatus));
    } catch (failure) {
      setError(tBackups(errorKey(failure)));
    }
  };
  const again = (fresh: boolean): void => {
    if (fresh) setChoices(noChoices);
    api.delete("/api/backups/restore", RestoreStatus).then(setStatus, load);
  };
  if (status === null) return <Spinner />;
  if (status.state !== "idle")
    return (
      <Card>
        <Outcome status={status} onAgain={again} />
      </Card>
    );
  const { step, number } = stepOf(choices);
  const { source, agent, day } = choices;
  const words = { today: t("today"), yesterday: t("yesterday") };
  const copiedAt = agent?.copiedAt ?? null;
  const newest = copiedAt === null ? "" : ago(copiedAt);
  const when = typeof day === "string" ? dayText(day, new Date(), language, words) : newest;
  return (
    <div className="stack">
      <Steps current={number} total={stepCount} title={t(stepTitles[step])} />
      {step === "where" && (
        <WhereStep
          view={view}
          onPick={(picked) => {
            setChoices({ ...noChoices, source: picked });
          }}
        />
      )}
      {step === "agent" && source !== null && (
        <AgentStep
          source={source}
          onPick={(picked) => {
            setChoices({ ...choices, agent: picked });
          }}
          onBack={() => {
            setChoices(noChoices);
          }}
        />
      )}
      {step === "copy" && agent !== null && (
        <CopyStep
          agent={agent}
          onPick={(picked) => {
            setChoices({ ...choices, day: picked });
          }}
        />
      )}
      {step === "to" && agent !== null && (
        <ToStep agent={agent} when={when} error={error} onStart={(to) => void start(to)} />
      )}
      {step !== "where" && (
        <div>
          <Button
            variant="ghost"
            icon="chevron-left"
            onClick={() => {
              setError(null);
              setChoices(goBack(choices));
            }}
          >
            {t("goBack")}
          </Button>
        </div>
      )}
    </div>
  );
}
