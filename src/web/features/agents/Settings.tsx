import { useEffect, useRef, useState, type ReactNode } from "react";
import { Agent } from "../../../shared/agents.ts";
import { useFeatures } from "../../app/agents-context.tsx";
import { api } from "../../app/api.ts";
import { FolderWay } from "../../app/folders/FolderWay.tsx";
import { useT } from "../../app/i18n/index.ts";
import { useRouter } from "../../app/router.tsx";
import { Button, Card, Dialog, Toggle, useToast } from "../../app/ui/index.ts";
import { AgentEngine } from "../engines/index.tsx";
import { removingAgents } from "./data.ts";
import { messages } from "./messages.ts";
import { NameField } from "./NameField.tsx";
import { aiAnchor } from "./paths.ts";
import { Permissions } from "./Permissions.tsx";
import { ColorPicker, IconPicker } from "./pickers.tsx";
import { SaveNote } from "./SaveNote.tsx";
import { useSaving } from "./saving.ts";

// The settings of one agent. Each change saves at once.
export function AgentSettings({
  agent,
  onSaved,
}: {
  readonly agent: Agent;
  readonly onSaved: (agent: Agent) => void;
}): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const { navigate } = useRouter();
  const features = useFeatures();
  const { states, save } = useSaving(agent.id, onSaved);
  const [asking, setAsking] = useState(false);
  const [askingTrust, setAskingTrust] = useState(false);
  const [removing, setRemoving] = useState(false);
  // "Choose another AI" of a chat comes straight to the AI.
  const ai = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (location.hash === `#${aiAnchor}`) ai.current?.scrollIntoView({ block: "center" });
  }, []);

  const remove = async (): Promise<void> => {
    setRemoving(true);
    removingAgents.add(agent.id);
    try {
      await api.delete(`/api/agents/${encodeURIComponent(agent.id)}`, Agent.optional());
    } catch {
      removingAgents.delete(agent.id);
      setRemoving(false);
      toast.show("error", t("errGeneric"));
      return;
    }
    removingAgents.delete(agent.id);
    toast.show("success", t("removed", { name: agent.name }));
    navigate("/");
  };
  return (
    <section className="agents-settings">
      <h2 className="page__title">{t("settingsTitle")}</h2>
      <Card>
        <div className="stack">
          <div className="agents-settings__head">
            <h3 className="page__heading">{t("lookSection")}</h3>
            <SaveNote state={states.look} />
          </div>
          <NameField
            saved={agent.name}
            state={states.name}
            onSave={(name) => {
              save("name", { name });
            }}
          />
          <ColorPicker
            label={t("color")}
            value={agent.color}
            onChange={(color) => {
              save("look", { color });
            }}
          />
          <IconPicker
            label={t("icon")}
            color={agent.color}
            value={agent.icon}
            onChange={(icon) => {
              save("look", { icon });
            }}
          />
        </div>
      </Card>
      <Card>
        <div ref={ai} className="stack agents-settings__ai">
          <AgentEngine
            value={agent.engine}
            onChange={(engine) => {
              save("ai", { engine });
            }}
          />
          <SaveNote state={states.ai} />
        </div>
      </Card>
      <Card>
        <div className="stack">
          <div className="agents-settings__head">
            <h3 className="page__heading">{t("trustSection")}</h3>
            <SaveNote state={states.trust} />
          </div>
          <Toggle
            label={t("trust")}
            description={t("trustText")}
            checked={agent.trust === "full"}
            onChange={(on) => {
              if (on) setAskingTrust(true);
              else save("trust", { trust: "ask" });
            }}
          />
          {agent.trust !== "full" && <Permissions agent={agent} />}
        </div>
      </Card>
      <Card>
        <div className="stack">
          <div className="agents-settings__head">
            <h3 className="page__heading">{t("backupSection")}</h3>
            <SaveNote state={states.backup} />
          </div>
          <Toggle
            label={t("backup")}
            description={t("backupText")}
            checked={agent.backup}
            onChange={(on) => {
              save("backup", { backup: on });
            }}
          />
          {features.map(({ id, agent: add }) =>
            add?.BackupNote === undefined ? null : <add.BackupNote key={id} agent={agent} />,
          )}
        </div>
      </Card>
      <Card>
        <div className="stack">
          <div>
            <h3 className="page__heading">{t("folder")}</h3>
            <FolderWay path={agent.folder} />
          </div>
          <div>
            <Button
              variant="secondary"
              onClick={() => {
                setAsking(true);
              }}
            >
              {t("remove")}
            </Button>
            <p className="page__note">{t("removeNote")}</p>
          </div>
        </div>
      </Card>
      <Dialog
        open={askingTrust}
        title={t("trustTitle")}
        onClose={() => {
          setAskingTrust(false);
        }}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setAskingTrust(false);
              }}
            >
              {t("trustNo")}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setAskingTrust(false);
                save("trust", { trust: "full" });
              }}
            >
              {t("trustYes")}
            </Button>
          </>
        }
      >
        <p>{t("trustAsk")}</p>
      </Dialog>
      <Dialog
        open={asking}
        title={t("removeTitle")}
        onClose={() => {
          setAsking(false);
        }}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setAsking(false);
              }}
            >
              {t("cancel")}
            </Button>
            <Button variant="danger" busy={removing} onClick={() => void remove()}>
              {t("removeConfirm")}
            </Button>
          </>
        }
      >
        <p>{t("removeText")}</p>
      </Dialog>
    </section>
  );
}
