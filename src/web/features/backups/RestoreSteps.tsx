import { useEffect, useState, type ReactNode } from "react";
import { AgentDefaults, AgentList, type Agent } from "../../../shared/agents.ts";
import {
  FoundBackup,
  type BackupsView,
  type FoundAgent,
  type RestoreBody,
  type RestoreSource,
} from "../../../shared/backups.ts";
import { api, useApi } from "../../app/api.ts";
import { FolderPickerDialog } from "../../app/folders/FolderPickerDialog.tsx";
import { useT } from "../../app/i18n/index.ts";
import { usePreferences } from "../../app/preferences.tsx";
import {
  AgentAvatar,
  Button,
  Card,
  Dialog,
  EmptyState,
  Icon,
  Spinner,
  type IconName,
} from "../../app/ui/index.ts";
import { useAgo } from "./data.ts";
import { dayText, matchingAgent } from "./restore-flow.ts";
import { restoreMessages } from "./restore-messages.ts";
import { folderName } from "./words.ts";

function Option({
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

const mark = (name: IconName): ReactNode => (
  <span className="backups-place__icon">
    <Icon name={name} size={22} />
  </span>
);

export function LoadFailed({ onRetry }: { readonly onRetry: () => void }): ReactNode {
  const t = useT(restoreMessages);
  return (
    <EmptyState
      icon="warning"
      title={t("lookFailedTitle")}
      text={t("loadFailed")}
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
  const [picking, setPicking] = useState(false);
  return (
    <div className="backups-options">
      {view?.places.map((place) => (
        <Option
          key={place.id}
          icon={mark("drive")}
          title={folderName(place.path)}
          note={place.path}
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
      <FolderPickerDialog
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
        text={found === "failed" ? t("lookFailed") : t("noneText")}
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

// Step 4: a new agent, or in place of the one that is there.
export function ToStep({
  agent,
  when,
  error,
  onStart,
}: {
  readonly agent: FoundAgent;
  // The chosen copy, in words.
  readonly when: string;
  readonly error: string | null;
  readonly onStart: (to: RestoreBody["to"]) => void;
}): ReactNode {
  const t = useT(restoreMessages);
  const agents = useApi("/api/agents", AgentList);
  const defaults = useApi("/api/agents/defaults", AgentDefaults);
  const [chosen, setChosen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [asking, setAsking] = useState<Agent | null>(null);
  const [placing, setPlacing] = useState(false);
  if (agents.data === undefined || defaults.data === undefined) {
    if (agents.error === null && defaults.error === null) return <Spinner />;
    return (
      <LoadFailed
        onRetry={() => {
          agents.reload();
          defaults.reload();
        }}
      />
    );
  }
  const parent = chosen ?? defaults.data.parent;
  const same = matchingAgent(
    agent,
    agents.data.map((entry) => entry.agent),
  );
  return (
    <div className="backups-options">
      {same !== null && (
        <Option
          icon={<AgentAvatar color={same.color} icon={same.icon} />}
          title={t("over", { name: same.name })}
          note={t("overText", { name: same.name })}
          onClick={() => {
            setAsking(same);
          }}
        />
      )}
      <Option
        icon={mark("plus")}
        title={t("asNew")}
        note={t("asNewText", { parent })}
        onClick={() => {
          setPlacing(true);
        }}
      />
      {error !== null && (
        <p className="backups-place__bad" role="alert">
          {error}
        </p>
      )}
      <Dialog
        open={placing && !picking}
        title={t("parentTitle")}
        onClose={() => {
          setPlacing(false);
        }}
        actions={
          <>
            <Button
              icon="folder"
              onClick={() => {
                setPicking(true);
              }}
            >
              {t("changeParent")}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setPlacing(false);
                onStart({ kind: "new", parent });
              }}
            >
              {t("restore")}
            </Button>
          </>
        }
      >
        <p className="backups-wrap">{t("asNewText", { parent })}</p>
      </Dialog>
      <FolderPickerDialog
        open={picking}
        start={parent}
        title={t("parentTitle")}
        onClose={() => {
          setPicking(false);
        }}
        onPick={(path) => {
          setPicking(false);
          setChosen(path);
        }}
      />
      <Dialog
        open={asking !== null}
        title={t("overTitle", { name: asking?.name ?? "" })}
        onClose={() => {
          setAsking(null);
        }}
        actions={
          <>
            <Button
              onClick={() => {
                setAsking(null);
              }}
            >
              {t("cancel")}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (asking !== null) onStart({ kind: "over", agentId: asking.id });
                setAsking(null);
              }}
            >
              {t("overYes")}
            </Button>
          </>
        }
      >
        <p>{t("overAsk", { name: asking?.name ?? "", when })}</p>
      </Dialog>
    </div>
  );
}
