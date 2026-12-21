import { useEffect, useState, type SyntheticEvent, type ReactNode } from "react";
import { engineNames, type EngineName } from "../../../shared/engine-port.ts";
import { Agent, type UpdateAgentBody } from "../../../shared/agents.ts";
import { api } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { Link, useRouter } from "../../app/router.tsx";
import { Button, Card, Choice, Dialog, Icon, TextField, Toggle, useToast } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";
import { agentPath } from "./paths.ts";
import { ColorPicker, IconPicker } from "./pickers.tsx";

// The settings of one agent. Each change saves at once.
export function AgentSettings({ agent }: { readonly agent: Agent }): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const { navigate } = useRouter();
  const [name, setName] = useState(agent.name);
  const [asking, setAsking] = useState(false);
  const [removing, setRemoving] = useState(false);
  useEffect(() => {
    setName(agent.name);
  }, [agent.name]);

  const save = async (change: UpdateAgentBody): Promise<void> => {
    try {
      await api.patch(`/api/agents/${encodeURIComponent(agent.id)}`, change, Agent);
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
    try {
      await api.delete(`/api/agents/${encodeURIComponent(agent.id)}`, Agent.optional());
      toast.show("success", t("removed", { name: agent.name }));
      navigate("/");
    } catch {
      setRemoving(false);
      toast.show("error", t("errGeneric"));
    }
  };
  const engines = [
    { id: "none", label: t("engineNone") },
    ...engineNames.map((engine) => ({ id: engine, label: t(`engine-${engine}`) })),
  ];

  return (
    <section className="agents-settings">
      <Link to={agentPath(agent.id)} className="agent-page__back">
        <Icon name="chevron-left" size={18} />
        {t("backToAgent")}
      </Link>
      <h2 className="page__title">{t("settingsTitle")}</h2>
      <Card>
        <div className="stack">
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
          <Choice
            label={t("engine")}
            items={engines}
            value={agent.engine ?? "none"}
            onChange={(id) => void save({ engine: id === "none" ? null : (id as EngineName) })}
          />
          <p className="page__note">{t("engineNote")}</p>
          <Toggle
            label={t("trust")}
            description={t("trustText")}
            checked={agent.trust === "full"}
            onChange={(on) => void save({ trust: on ? "full" : "ask" })}
          />
          <Toggle
            label={t("backup")}
            description={t("backupText")}
            checked={agent.backup}
            onChange={(on) => void save({ backup: on })}
          />
        </div>
      </Card>
      <Card>
        <div className="stack">
          <div>
            <p className="agents-settings__label">{t("folder")}</p>
            <p className="agents-settings__path">{agent.folder}</p>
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
