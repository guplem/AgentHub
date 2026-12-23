import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  restoreChanged,
  RestoreStatus,
  type RestoreBody,
  type RestoreSource,
} from "../../../shared/backups.ts";
import { streamReset } from "../../../shared/events.ts";
import { api } from "../../app/api.ts";
import { useEvent, useEventStream } from "../../app/events.tsx";
import { FolderWay } from "../../app/folders/FolderWay.tsx";
import { useT } from "../../app/i18n/index.ts";
import { loadSeen } from "../../app/use-again.ts";
import { useNoAnswer } from "../../app/no-answer.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { Link } from "../../app/router.tsx";
import {
  Button,
  Icon,
  Loading,
  Meanwhile,
  Progress,
  StepCard,
  Steps,
  StepTitle,
} from "../../app/ui/index.ts";
import { agentPath } from "../agents/index.tsx";
import { useAgo, useBackups } from "./data.ts";
import { messages } from "./messages.ts";
import { dayText, noChoices, restoreBody, stepCount, stepOf } from "./restore-flow.ts";
import { useRestoreHistory } from "./restore-history.ts";
import { restoreMessages } from "./restore-messages.ts";
import { AgentStep, CopyStep, WhereStep } from "./RestoreSteps.tsx";
import { ToStep } from "./RestoreTo.tsx";
import { errorKey, fileLabel } from "./words.ts";

const stepTitles = { where: "stepWhere", agent: "stepAgent", copy: "stepCopy", to: "stepTo" } as const;

// How a restore goes, and how it ended.
function Outcome({
  status,
  onAgain,
  onRestored,
}: {
  readonly status: RestoreStatus;
  readonly onRestored?: ((agentId: string) => void) | undefined;
  readonly onAgain: (fresh: boolean) => Promise<unknown>;
}): ReactNode {
  // A screen reader hears what happens, and not the count of each file.
  const t = useT(restoreMessages);
  const { name } = status;
  if (status.state === "running")
    return (
      <div className="stack">
        <StepTitle>{t("running", { name })}</StepTitle>
        <Progress
          label={t("running", { name })}
          {...(status.total === 0 ? {} : { value: status.done / status.total })}
        />
        {status.total > 0 && (
          <p className="page__note">{t("progress", { done: status.done, total: status.total })}</p>
        )}
        <p className="page__note" role="status">
          {t("runningText")}
        </p>
        {status.canCancel && (
          <div>
            <Button icon="stop" onClick={() => onAgain(false)}>
              {t("stop")}
            </Button>
          </div>
        )}
        <Meanwhile />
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
          <StepTitle>{done ? t("doneTitle", { name }) : t("failedTitle", { name })}</StepTitle>
          <p>{status.problem === null ? t("doneText") : t(`problem-${status.problem}`)}</p>
          {!done && <p className="page__note">{status.halfDone ? t("halfDone") : t("unchanged")}</p>}
        </div>
      </div>
      {status.safetyCopy !== null && (
        <div>
          <p>{done ? t("doneSafety") : t("safetyThere")}</p>
          <FolderWay path={status.safetyCopy} />
        </div>
      )}
      {status.leftOut && <p className="page__note">{t("leftOut")}</p>}
      {status.skipped.length > 0 && (
        <div>
          <p>{t("doneSkipped")}</p>
          <ul className="backups-files">
            {status.skipped.slice(0, 20).map((path) => (
              <li key={path}>{fileLabel(path, t("aChat"))}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="actions backups-actions">
        {status.agentId !== null && onRestored !== undefined && (
          <Button
            variant="primary"
            onClick={() => {
              if (status.agentId === null) return null;
              onRestored(status.agentId);
              return onAgain(true);
            }}
          >
            {t("goOn")}
          </Button>
        )}
        {status.agentId !== null && onRestored === undefined && (
          <Link to={agentPath(status.agentId)} className="ui-button ui-button--primary ui-button--md">
            <span className="ui-button__text">{t("openAgent", { name })}</span>
          </Link>
        )}
        <Button variant={done ? "secondary" : "primary"} onClick={() => onAgain(done)}>
          {done ? t("another") : t("retry")}
        </Button>
      </div>
    </div>
  );
}

// "Restore an agent from a backup", one question at a time. It works with no backup set up yet, so it
// also moves agents to a new computer.
export function RestoreAgent({
  onRestored,
  onBack,
  start: from = null,
}: {
  // The way out of the first step, where the page has none of its own.
  readonly onBack?: () => void;
  // Where the backup is, when the person has chosen it already.
  readonly start?: RestoreSource | null;
  // The setup goes on with the agent instead of opening it.
  readonly onRestored?: (agentId: string) => void;
}): ReactNode {
  const t = useT(restoreMessages);
  const tBackups = useT(messages);
  const noAnswer = useNoAnswer();
  const { language } = usePreferences();
  const ago = useAgo();
  const { view } = useBackups();
  const [status, setStatus] = useState<RestoreStatus | null>(null);
  const [failed, setFailed] = useState(false);
  // How many news came. An answer that is older than the last one says nothing new.
  const news = useRef(0);
  const steps = useRef<HTMLDivElement>(null);
  const { choices, answer, back, reset, close, reopen } = useRestoreHistory({ ...noChoices, source: from });
  const [error, setError] = useState<string | null>(null);
  const { step, number } = stepOf(choices);
  // The button that was pressed is gone in the next step, so the keyboard goes to the new question.
  const shown = useRef(number);
  useEffect(() => {
    if (shown.current !== number) steps.current?.focus();
    shown.current = number;
  }, [number]);
  const load = (): Promise<unknown> => {
    const before = news.current;
    return loadSeen(
      api.get("/api/backups/restore", RestoreStatus).then(
        (value) => {
          setFailed(false);
          if (news.current === before) setStatus(value);
        },
        () => {
          setFailed(true);
        },
      ),
    );
  };
  useEffect(() => {
    void load();
  }, []);
  useEvent(restoreChanged, (value) => {
    news.current += 1;
    setStatus(value);
  });
  useEventStream((envelope) => {
    if (envelope.type === streamReset.type) void load();
  });
  const start = async (to: RestoreBody["to"]): Promise<void> => {
    const body = restoreBody(choices, to, language);
    if (body === null) return;
    setError(null);
    const before = news.current;
    try {
      const value = await api.post("/api/backups/restore", body, RestoreStatus);
      close();
      if (news.current === before) setStatus(value);
    } catch (failure) {
      setError(tBackups(errorKey(failure)));
    }
  };
  const again = (fresh: boolean): Promise<unknown> => {
    if (fresh) reset(noChoices);
    else reopen();
    return api.delete("/api/backups/restore", RestoreStatus).then(setStatus, load);
  };
  if (status === null)
    return failed ? (
      <div className="stack" role="alert">
        <StepTitle>{t("lookFailedTitle")}</StepTitle>
        <p>{noAnswer}</p>
        <Button variant="primary" icon="refresh" onClick={load}>
          {t("retry")}
        </Button>
        {onBack !== undefined && (
          <Button variant="ghost" icon="chevron-left" onClick={onBack}>
            {t("goBack")}
          </Button>
        )}
      </div>
    ) : (
      <Loading what="backups" />
    );
  if (status.state !== "idle")
    return (
      <StepCard>
        <Outcome status={status} onAgain={again} onRestored={onRestored} />
      </StepCard>
    );
  const { source, agent, day } = choices;
  const words = { today: t("today"), yesterday: t("yesterday") };
  const copiedAt = agent?.copiedAt ?? null;
  const newest = copiedAt === null ? "" : ago(copiedAt);
  const past = typeof day === "string" ? dayText(day, new Date(), language, words) : null;
  const when = past ?? newest;
  const title = t(stepTitles[step], { name: agent?.name ?? "" });
  return (
    <div className="stack" ref={steps} tabIndex={-1} role="group" aria-label={title}>
      <Steps current={number} total={stepCount} title={title} />
      {step === "to" && (
        <p className="page__note">{t("chosenCopy", { copy: past ?? t("newestShort", { when: newest }) })}</p>
      )}
      {step === "where" && (
        <WhereStep
          view={view}
          onPick={(picked) => {
            answer({ ...noChoices, source: picked });
          }}
        />
      )}
      {step === "agent" && source !== null && (
        <AgentStep
          source={source}
          onPick={(picked) => {
            answer({ ...choices, agent: picked });
          }}
          view={view}
          onBack={back}
        />
      )}
      {step === "copy" && agent !== null && (
        <CopyStep
          agent={agent}
          onPick={(picked) => {
            answer({ ...choices, day: picked });
          }}
        />
      )}
      {step === "to" && agent !== null && <ToStep agent={agent} when={when} error={error} onStart={start} />}
      {(step !== "where" || onBack !== undefined) && (
        <div className="stack">
          <Button
            variant="ghost"
            icon="chevron-left"
            onClick={() => {
              setError(null);
              if (step === "where") onBack?.();
              else back();
            }}
          >
            {t("goBack")}
          </Button>
        </div>
      )}
    </div>
  );
}
