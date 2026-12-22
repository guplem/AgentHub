import { useRef, useState, type ReactNode } from "react";
import { Agent, AgentList } from "../../../../shared/agents.ts";
import { api } from "../../../app/api.ts";
import { FolderPicker } from "../../../app/folders/FolderPicker.tsx";
import { useT } from "../../../app/i18n/index.ts";
import { useNoAnswer } from "../../../app/no-answer.ts";
import { Link, useRouter } from "../../../app/router.tsx";
import { Button, Icon, StepCard, useToast } from "../../../app/ui/index.ts";
import { agentPath } from "../paths.ts";
import { FolderNotes } from "./FolderNotes.tsx";
import { errorKey } from "./logic.ts";
import { messages } from "./messages.ts";

// "Add a folder I already have": the person goes to the folder of an agent and adds it.
export function AddFolder({
  onAdded,
  onBack,
}: {
  readonly onAdded: (agent: Agent) => void;
  // The way back, where the page has none of its own.
  readonly onBack?: () => void;
}): ReactNode {
  const t = useT(messages);
  const noAnswer = useNoAnswer();
  const toast = useToast();
  const [folder, setFolder] = useState<string | null>(null);
  // The picker reports the home folder when it opens. "Add" waits until the person goes somewhere.
  const [moved, setMoved] = useState(false);
  const reports = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The agent that already lives in the chosen folder, to open it instead.
  const [existing, setExisting] = useState<Agent | null>(null);
  const add = async (): Promise<void> => {
    if (folder === null) return;
    setBusy(true);
    setError(null);
    try {
      const agent = await api.post("/api/agents/add", { folder }, Agent);
      toast.show("success", t("added", { name: agent.name }));
      onAdded(agent);
    } catch (failure) {
      setBusy(false);
      const key = errorKey(failure);
      setError(t(key, { check: noAnswer }));
      if (key === "error-already-added") {
        const list = await api.get("/api/agents", AgentList).catch(() => []);
        const same = (path: string): string => path.replace(/[\\/]+$/, "").toLowerCase();
        setExisting(list.find((entry) => same(entry.agent.folder) === same(folder))?.agent ?? null);
      }
    }
  };
  return (
    <div className="stack">
      <p>{t("addText")}</p>
      <StepCard>
        <FolderPicker
          existing
          value={folder}
          onChange={(path) => {
            setError(null);
            setExisting(null);
            setFolder(path);
            reports.current += 1;
            if (reports.current > 1) setMoved(true);
          }}
        />
      </StepCard>
      {folder !== null && moved && error === null && <FolderNotes folder={folder} />}
      <div className="actions agents-create__actions page__actions">
        {/* Beside the button that failed, so the bar never covers why. */}
        {error !== null && (
          <p className="agents-create__error" role="alert">
            {error}
          </p>
        )}
        {existing !== null && (
          <Link to={agentPath(existing.id)} className="agent-page__back">
            {t("openIt", { name: existing.name })}
            <Icon name="chevron-right" size={18} />
          </Link>
        )}
        <Button
          variant="primary"
          icon="plus"
          busy={busy}
          disabled={folder === null || !moved}
          onClick={() => void add()}
        >
          {t("addButton")}
        </Button>
        {onBack !== undefined && (
          <Button variant="ghost" icon="chevron-left" onClick={onBack}>
            {t("back")}
          </Button>
        )}
      </div>
    </div>
  );
}

export function AddPage(): ReactNode {
  const t = useT(messages);
  const { navigate } = useRouter();
  return (
    <section className="page">
      <div className="page__top">
        <Link to="/" className="page__top-back" aria-label={t("backToAgents")} title={t("backToAgents")}>
          <Icon name="chevron-left" />
        </Link>
        <h1 className="page__title">{t("addTitle")}</h1>
      </div>
      <AddFolder
        onAdded={(agent) => {
          navigate(agentPath(agent.id));
        }}
      />
    </section>
  );
}
