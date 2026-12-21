import { useState, type ReactNode } from "react";
import { Agent } from "../../../../shared/agents.ts";
import { api } from "../../../app/api.ts";
import { FolderPicker } from "../../../app/folders/FolderPicker.tsx";
import { useT } from "../../../app/i18n/index.ts";
import { Link, useRouter } from "../../../app/router.tsx";
import { Button, Card, Icon, useToast } from "../../../app/ui/index.ts";
import { agentPath } from "../paths.ts";
import { errorKey } from "./logic.ts";
import { messages } from "./messages.ts";

// "Add a folder I already have": the person goes to the folder of an agent and adds it.
export function AddPage(): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const { navigate } = useRouter();
  const [folder, setFolder] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const add = async (): Promise<void> => {
    if (folder === null) return;
    setBusy(true);
    setError(null);
    try {
      const agent = await api.post("/api/agents/add", { folder }, Agent);
      toast.show("success", t("added", { name: agent.name }));
      navigate(agentPath(agent.id));
    } catch (failure) {
      setBusy(false);
      setError(t(errorKey(failure)));
    }
  };
  return (
    <section className="page agents-add">
      <Link to="/" className="agent-page__back">
        <Icon name="chevron-left" size={18} />
        {t("back")}
      </Link>
      <h1 className="page__title">{t("addTitle")}</h1>
      <p>{t("addText")}</p>
      <Card>
        <FolderPicker
          value={folder}
          onChange={(path) => {
            setError(null);
            setFolder(path);
          }}
        />
      </Card>
      {error !== null && (
        <p className="agents-create__error" role="alert">
          {error}
        </p>
      )}
      <div className="agents-create__actions">
        <Button
          variant="primary"
          icon="plus"
          busy={busy}
          disabled={folder === null}
          onClick={() => void add()}
        >
          {t("addButton")}
        </Button>
      </div>
    </section>
  );
}
