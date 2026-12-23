import { useState, type ReactNode } from "react";
import { AgentDefaults, AgentList, type Agent } from "../../../shared/agents.ts";
import type { FoundAgent, RestoreBody } from "../../../shared/backups.ts";
import { useApi } from "../../app/api.ts";
import { FolderPickerDialog } from "../../app/folders/FolderPickerDialog.tsx";
import { FolderWay, useFolderWay } from "../../app/folders/FolderWay.tsx";
import { useT } from "../../app/i18n/index.ts";
import { AgentAvatar, Button, Dialog, Loading } from "../../app/ui/index.ts";
import { isRepeated, matchingAgent, repeatedNames } from "./restore-flow.ts";
import { restoreMessages } from "./restore-messages.ts";
import { LoadFailed, mark, Option } from "./RestoreSteps.tsx";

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
  readonly onStart: (to: RestoreBody["to"]) => Promise<void>;
}): ReactNode {
  const t = useT(restoreMessages);
  const way = useFolderWay();
  const agents = useApi("/api/agents", AgentList);
  const defaults = useApi("/api/agents/defaults", AgentDefaults);
  const [chosen, setChosen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [asking, setAsking] = useState<Agent | null>(null);
  const [placing, setPlacing] = useState(false);
  // The dialog closes at once, because its Cancel could not stop a restore that began.
  const [starting, setStarting] = useState(false);
  const start = (to: RestoreBody["to"]): void => {
    setStarting(true);
    void onStart(to).finally(() => {
      setStarting(false);
    });
  };
  if (agents.data === undefined || defaults.data === undefined) {
    if (agents.error === null && defaults.error === null) return <Loading what="agents" />;
    return <LoadFailed onRetry={() => Promise.all([agents.reload(), defaults.reload()])} />;
  }
  if (starting) return <Loading what="restore" />;
  const parent = chosen ?? defaults.data.parent;
  const same = matchingAgent(
    agent,
    agents.data.map((entry) => entry.agent),
  );
  const twins = repeatedNames(agents.data.map((entry) => entry.agent));
  const overText = same === null ? "" : t("overText", { name: same.name });
  return (
    <div className="backups-options">
      {same !== null && (
        <Option
          icon={<AgentAvatar color={same.color} icon={same.icon} />}
          title={t("over", { name: same.name })}
          note={isRepeated(twins, same.name) ? `${way(same.folder)}. ${overText}` : overText}
          onClick={() => {
            setAsking(same);
          }}
        />
      )}
      <Option
        icon={mark("plus")}
        title={t("asNew")}
        note={t("asNewText", { parent: way(parent) })}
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
                start({ kind: "new", parent });
              }}
            >
              {t("restore")}
            </Button>
          </>
        }
      >
        <p>{t("asNewText", { parent: way(parent) })}</p>
        <FolderWay path={parent} />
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
                if (asking !== null) start({ kind: "over", agentId: asking.id });
                setAsking(null);
              }}
            >
              {t("overYes")}
            </Button>
          </>
        }
      >
        <p>{t("overAsk", { name: asking?.name ?? "", when })}</p>
        {asking !== null && isRepeated(twins, asking.name) && <FolderWay path={asking.folder} />}
      </Dialog>
    </div>
  );
}
