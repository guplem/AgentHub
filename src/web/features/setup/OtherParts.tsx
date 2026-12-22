import { useEffect, useState, type ReactNode } from "react";
import { HelpLink } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Button, Card, Icon, Spinner } from "../../app/ui/index.ts";
import {
  BackupsPlaces,
  BackupsState,
  hasPicked,
  SafePlace,
  useBackups,
  useGitHubSetup,
} from "../backups/index.tsx";
import { ComputerSettings } from "../desktop/index.tsx";
import { isLocalPage, OpenOnDevice, PhoneSteps, RemoteSetup, useRemoteStatus } from "../remote/index.tsx";
import { messages } from "./messages.ts";
import { Good, type PartProps } from "./parts.tsx";

function Later({ settle }: Pick<PartProps, "settle">): ReactNode {
  const t = useT(messages);
  return (
    <Button
      variant="secondary"
      onClick={() => {
        settle("skipped");
      }}
    >
      {t("later")}
    </Button>
  );
}

function GoOn({ settle, label }: Pick<PartProps, "settle"> & { readonly label?: string }): ReactNode {
  const t = useT(messages);
  return (
    <Button
      variant="primary"
      onClick={() => {
        settle("done");
      }}
    >
      {label ?? t("goOn")}
    </Button>
  );
}

// Part 4: use it from the phone. The person starts it, so nobody meets Tailscale by surprise.
export function PhonePart({ settle }: PartProps): ReactNode {
  const t = useT(messages);
  const remote = useRemoteStatus();
  const [started, setStarted] = useState(false);
  const { status } = remote;
  if (!isLocalPage(location.hostname))
    return (
      <Good title={t("phoneAwayTitle")} text={t("phoneAwayText")}>
        <GoOn settle={settle} />
      </Good>
    );
  const ready = status?.step === "ready" ? status : null;
  if (!started && ready === null)
    return (
      <Card>
        <div className="stack">
          <span className="setup-choice__icon">
            <Icon name="smartphone" size={28} />
          </span>
          <p>{t("phoneText")}</p>
          <div className="setup-actions">
            <Button
              variant="primary"
              onClick={() => {
                setStarted(true);
              }}
            >
              {t("phoneStart")}
            </Button>
            <Later settle={settle} />
          </div>
          <HelpLink topic="phone" />
        </div>
      </Card>
    );
  return (
    <div className="stack">
      {ready !== null ? (
        <>
          <PhoneSteps status={ready} />
          {ready.address !== null && <OpenOnDevice address={ready.address} />}
        </>
      ) : remote.failed && status === undefined ? (
        <div className="stack" role="alert">
          <p>{t("loadFailed")}</p>
          <Button icon="refresh" className="setup-start" onClick={remote.check}>
            {t("retry")}
          </Button>
        </div>
      ) : (
        <>
          <p>{t("phoneIntro")}</p>
          <RemoteSetup remote={remote} />
        </>
      )}
      <div className="setup-actions">
        {ready !== null && <GoOn settle={settle} label={t("phoneThere")} />}
        <Later settle={settle} />
      </div>
      <HelpLink topic="phone" />
    </div>
  );
}

// Part 2: a safe place, before the first agent, because it decides where new agents live. The page
// keeps the questions open until the last answer, also when a place is there meanwhile. GitHub comes
// after the folder, also for a person who left the folder for later.
export function BackupsPart({ settle, act }: PartProps): ReactNode {
  const t = useT(messages);
  const { view } = useBackups();
  const github = useGitHubSetup(view);
  const [asking, setAsking] = useState<boolean | null>(null);
  // The person answered, also with a folder that is no backup place.
  const [chosen, setChosen] = useState(false);
  const picked = view === undefined ? null : hasPicked(view);
  useEffect(() => {
    if (picked !== null) setAsking((before) => before ?? !picked);
  }, [picked]);
  if (view === undefined || asking === null) return <Spinner />;
  const close = (): void => {
    setAsking(false);
  };
  if (asking)
    return (
      <div className="stack">
        <SafePlace
          hasAgents={view.agents.length > 0}
          onAgent={(id, how) => {
            act({ do: "agent", agent: { id, how, purpose: "" } });
          }}
          onSaved={() => {
            setChosen(true);
          }}
          onDone={close}
        />
        <div className="setup-actions">
          {picked === true || chosen ? (
            <Button onClick={close}>{t("backupsClose")}</Button>
          ) : github === null ? (
            <Later settle={settle} />
          ) : (
            <Button onClick={close}>{t("backupsLater")}</Button>
          )}
        </div>
        <HelpLink topic="backups" />
      </div>
    );
  const done = picked === true || chosen;
  return (
    <div className="stack">
      <Card>
        <div className="stack">
          <BackupsState view={view} />
          {picked === true && view.state !== "problem" && <p>{t("backupsGot")}</p>}
          <div className="setup-actions">
            {done ? <GoOn settle={settle} /> : <Later settle={settle} />}
            <Button
              icon="plus"
              onClick={() => {
                setAsking(true);
              }}
            >
              {t(picked === true ? "backupsMore" : "backupsFirst")}
            </Button>
          </div>
        </div>
      </Card>
      {/* A backup that does not work shows its place, which says what to do. */}
      {view.state === "problem" && (
        <Card>
          <BackupsPlaces />
        </Card>
      )}
      {github}
      <HelpLink topic="backups" />
    </div>
  );
}

// Part 5: start with the computer, keep it awake, updates. All of it works as it comes.
export function ComputerPart({ settle }: PartProps): ReactNode {
  const t = useT(messages);
  return (
    <div className="stack">
      <p>{t("computerText")}</p>
      <ComputerSettings heading={false} />
      <div className="setup-actions">
        <GoOn settle={settle} />
      </div>
    </div>
  );
}
