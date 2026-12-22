import { useEffect, useRef, useState, type SyntheticEvent, type ReactNode } from "react";
import { Agent, type UpdateAgentBody } from "../../../shared/agents.ts";
import { useFeatures } from "../../app/agents-context.tsx";
import { api } from "../../app/api.ts";
import { FolderWay } from "../../app/folders/FolderWay.tsx";
import { useT } from "../../app/i18n/index.ts";
import { useRouter } from "../../app/router.tsx";
import { Button, Card, Dialog, TextField, Toggle, useToast } from "../../app/ui/index.ts";
import { AgentEngine } from "../engines/index.tsx";
import { removingAgents } from "./data.ts";
import { messages } from "./messages.ts";
import { Permissions } from "./Permissions.tsx";
import { ColorPicker, IconPicker } from "./pickers.tsx";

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
  const [name, setName] = useState(agent.name);
  const [asking, setAsking] = useState(false);
  const [askingTrust, setAskingTrust] = useState(false);
  const sent = useRef(0);
  const shown = useRef(0);
  const [removing, setRemoving] = useState(false);
  useEffect(() => {
    setName(agent.name);
  }, [agent.name]);

  const save = async (change: UpdateAgentBody): Promise<void> => {
    // The server saves the changes in order, so the answer to the latest one holds them all. An
    // older answer that arrives late must not undo a newer change on the screen.
    sent.current += 1;
    const mine = sent.current;
    try {
      const saved = await api.patch(`/api/agents/${encodeURIComponent(agent.id)}`, change, Agent);
      if (mine > shown.current) {
        shown.current = mine;
        onSaved(saved);
      }
      toast.show("success", t("saved"));
    } catch {
      toast.show("error", t("saveError"));
    }
  };
  const onName = (event: SyntheticEvent): void => {
    event.preventDefault();
    const clean = name.replace(/\s+/g, " ").trim();
    if (clean === "" || clean === agent.name) return;
    void save({ name: clean });
  };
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
          <h3 className="page__heading">{t("lookSection")}</h3>
          <form className="agents-settings__name" onSubmit={onName}>
            <TextField
              label={t("name")}
              value={name}
              maxLength={80}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={name.trim() === "" || name.trim() === agent.name}
            >
              {t("save")}
            </Button>
          </form>
          <ColorPicker label={t("color")} value={agent.color} onChange={(color) => void save({ color })} />
          <IconPicker
            label={t("icon")}
            color={agent.color}
            value={agent.icon}
            onChange={(icon) => void save({ icon })}
          />
        </div>
      </Card>
      <Card>
        <div className="stack">
          <AgentEngine value={agent.engine} onChange={(engine) => void save({ engine })} />
        </div>
      </Card>
      <Card>
        <div className="stack">
          <h3 className="page__heading">{t("trustSection")}</h3>
          <Toggle
            label={t("trust")}
            description={t("trustText")}
            checked={agent.trust === "full"}
            onChange={(on) => {
              if (on) setAskingTrust(true);
              else void save({ trust: "ask" });
            }}
          />
          {agent.trust !== "full" && <Permissions agent={agent} />}
        </div>
      </Card>
      <Card>
        <div className="stack">
          <h3 className="page__heading">{t("backupSection")}</h3>
          <Toggle
            label={t("backup")}
            description={t("backupText")}
            checked={agent.backup}
            onChange={(on) => void save({ backup: on })}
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
              variant="danger"
              icon="trash"
              onClick={() => {
                setAsking(true);
              }}
            >
              {t("remove")}
            </Button>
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
                void save({ trust: "full" });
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
