import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  FoundBackup,
  type BackupsView,
  type FoundAgent,
  type RestoreSource,
} from "../../../shared/backups.ts";
import { api } from "../../app/api.ts";
import { FolderPickerDialog } from "../../app/folders/FolderPickerDialog.tsx";
import { useFolderWay } from "../../app/folders/FolderWay.tsx";
import { useT } from "../../app/i18n/index.ts";
import { useNoAnswer } from "../../app/no-answer.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { AgentAvatar, Button, Card, EmptyState, Icon, Spinner, type IconName } from "../../app/ui/index.ts";
import { useAgo } from "./data.ts";
import { githubMessages } from "./github-messages.ts";
import { GitHubConnect } from "./GitHub.tsx";
import { useGitHub } from "./use-github.ts";
import { dayText } from "./restore-flow.ts";
import { messages } from "./messages.ts";
import { restoreMessages } from "./restore-messages.ts";
import { folderName } from "./words.ts";

export function Option({
  icon,
  title,
  note,
  onClick,
}: {
  readonly icon: ReactNode;
  readonly title: string;
  readonly note?: string;
  readonly onClick: () => void;
}): ReactNode {
  return (
    <Card as="button" className="backups-option" onClick={onClick}>
      {icon}
      <span className="backups-option__text">
        <span className="backups-option__title">{title}</span>
        {note !== undefined && <span className="backups-option__note">{note}</span>}
      </span>
      <Icon name="chevron-right" size={20} />
    </Card>
  );
}

export const mark = (name: IconName): ReactNode => (
  <span className="backups-place__icon">
    <Icon name={name} size={22} />
  </span>
);

export function LoadFailed({ onRetry }: { readonly onRetry: () => void }): ReactNode {
  const t = useT(restoreMessages);
  const noAnswer = useNoAnswer();
  return (
    <EmptyState
      icon="warning"
      title={t("lookFailedTitle")}
      text={noAnswer}
      actions={
        <Button variant="primary" icon="refresh" onClick={onRetry}>
          {t("retry")}
        </Button>
      }
    />
  );
}

// Step 1: the places that Agent Hub knows, or any folder.
export function WhereStep({
  view,
  onPick,
}: {
  readonly view: BackupsView | undefined;
  readonly onPick: (source: RestoreSource) => void;
}): ReactNode {
  const t = useT(restoreMessages);
  const tGitHub = useT(githubMessages);
  const tBackups = useT(messages);
  const way = useFolderWay();
  const [picking, setPicking] = useState(false);
  const github = useGitHub();
  const [joining, setJoining] = useState(false);
  const connected =
    view?.places.some((place) => place.kind === "github" && place.problem !== "signed-out") === true;
  // Once GitHub is there, the person goes on by themselves.
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  });
  useEffect(() => {
    if (joining && connected && github.status?.state === "idle") pick.current({ kind: "github" });
  }, [joining, connected, github.status?.state]);
  return (
    <div className="backups-options">
      {connected ? (
        <Option
          icon={mark("cloud")}
          title={tGitHub("name")}
          note={tGitHub("restoreText")}
          onClick={() => {
            onPick({ kind: "github" });
          }}
        />
      ) : null}
      {view?.places
        .filter((place) => place.kind !== "github")
        .map((place) => (
          <Option
            key={place.id}
            icon={mark(place.kind === "computer" ? "laptop" : "drive")}
            title={place.kind === "computer" ? tBackups("thisComputer") : folderName(place.path)}
            note={place.kind === "computer" ? tBackups("onlineDays") : way(place.path)}
            onClick={() => {
              onPick({ kind: "folder", path: place.path });
            }}
          />
        ))}
      <Option
        icon={mark("folder-open")}
        title={t("otherFolder")}
        note={t("otherFolderText")}
        onClick={() => {
          setPicking(true);
        }}
      />
      {!connected && !joining && github.status !== undefined && github.status.state !== "not-ready" && (
        <Option
          icon={mark("cloud")}
          title={tGitHub("name")}
          note={tGitHub("restoreText")}
          onClick={() => {
            setJoining(true);
          }}
        />
      )}
      {!connected && joining && (
        <Card>
          <GitHubConnect login={github} />
        </Card>
      )}
      <FolderPickerDialog
        existing
        open={picking}
        start={null}
        title={t("pickTitle")}
        onClose={() => {
          setPicking(false);
        }}
        onPick={(path) => {
          setPicking(false);
          onPick({ kind: "folder", path });
        }}
      />
    </div>
  );
}

// Step 2: the agents in that backup.
export function AgentStep({
  source,
  onPick,
  onBack,
}: {
  readonly source: RestoreSource;
  readonly onPick: (agent: FoundAgent) => void;
  readonly onBack: () => void;
}): ReactNode {
  const t = useT(restoreMessages);
  const ago = useAgo();
  const [found, setFound] = useState<readonly FoundAgent[] | "failed" | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    setFound(null);
    api.post("/api/backups/restore/find", source, FoundBackup).then(
      ({ agents }) => {
        if (current) setFound(agents);
      },
      () => {
        if (current) setFound("failed");
      },
    );
    return () => {
      current = false;
    };
  }, [source, version]);
  if (found === null)
    return (
      <p className="backups-looking" role="status">
        <Spinner decorative /> {t("looking")}
      </p>
    );
  if (found === "failed" || found.length === 0)
    return (
      <EmptyState
        icon={found === "failed" ? "warning" : "folder"}
        title={found === "failed" ? t("lookFailedTitle") : t("noneTitle")}
        text={
          found === "failed" ? t(source.kind === "github" ? "lookFailedOnline" : "lookFailed") : t("noneText")
        }
        actions={
          <>
            {found === "failed" && (
              <Button
                variant="primary"
                icon="refresh"
                onClick={() => {
                  setVersion((count) => count + 1);
                }}
              >
                {t("retry")}
              </Button>
            )}
            <Button variant={found === "failed" ? "secondary" : "primary"} onClick={onBack}>
              {t("chooseOther")}
            </Button>
          </>
        }
      />
    );
  const newest = (agent: FoundAgent): string | null =>
    agent.copiedAt === null ? null : t("lastCopy", { when: ago(agent.copiedAt) });
  return (
    <div className="backups-options">
      {found.map((agent) => {
        const note = newest(agent);
        return (
          <Option
            key={agent.key}
            icon={<AgentAvatar color={agent.color} icon={agent.icon} />}
            title={agent.name}
            {...(note === null ? {} : { note })}
            onClick={() => {
              onPick(agent);
            }}
          />
        );
      })}
    </div>
  );
}

// Step 3: the newest copy, or an earlier day.
export function CopyStep({
  agent,
  onPick,
}: {
  readonly agent: FoundAgent;
  readonly onPick: (day: string | null) => void;
}): ReactNode {
  const t = useT(restoreMessages);
  const { language } = usePreferences();
  const ago = useAgo();
  const words = { today: t("today"), yesterday: t("yesterday") };
  return (
    <div className="backups-options">
      {agent.copiedAt !== null && (
        <Option
          icon={mark("check-circle")}
          title={t("newest")}
          note={ago(agent.copiedAt)}
          onClick={() => {
            onPick(null);
          }}
        />
      )}
      {agent.days.length > 0 && <p className="page__note">{t("earlier")}</p>}
      {agent.days.map((day) => (
        <Option
          key={day}
          icon={mark("calendar")}
          title={dayText(day, new Date(), language, words)}
          onClick={() => {
            onPick(day);
          }}
        />
      ))}
    </div>
  );
}
