import { useEffect, type ReactNode } from "react";
import { setupParts, type SetupState } from "../../../shared/setup.ts";
import { useFeatures } from "../../app/agents-context.tsx";
import { useT } from "../../app/i18n/index.ts";
import { useRouter } from "../../app/router.tsx";
import { AgentAvatar, Button, Icon, Loading } from "../../app/ui/index.ts";
import { agentPath, useAgents } from "../agents/index.tsx";
import { HelpInPlace } from "../help/index.tsx";
import { messages } from "./messages.ts";
import { LoadFailed, type PartProps } from "./parts.tsx";

// The last screen: warm, short, and one button into the first chat.
export function Ready({ state, act }: Pick<PartProps, "act"> & { readonly state: SetupState }): ReactNode {
  const t = useT(messages);
  const { navigate } = useRouter();
  const features = useFeatures();
  const { agents, error, reload } = useAgents();
  const { finished } = state;
  useEffect(() => {
    if (!finished) act({ do: "finish" });
  }, [finished, act]);
  if (agents === undefined)
    return error === null ? <Loading what="agents" /> : <LoadFailed onRetry={reload} />;
  const agent = (agents.find((entry) => entry.agent.id === state.agent?.id) ?? agents[0])?.agent;
  const later = setupParts.filter((part) => state.parts[part] === "skipped").map((part) => t(part));
  const openChat = (): void => {
    if (agent === undefined) {
      navigate("/agents/new");
      return;
    }
    // A new agent opens the chat that finishes it. Any other one opens as it is.
    const made = state.agent?.id === agent.id && state.agent.how === "created" ? state.agent : null;
    const first =
      made === null
        ? undefined
        : features
            .map((feature) => feature.agent?.afterCreate?.(agent, made.purpose) ?? null)
            .find((path) => path !== null);
    navigate(first ?? agentPath(agent.id));
  };
  return (
    <section className="setup-ready">
      {agent === undefined ? (
        <span className="setup-mark">
          <Icon name="check" size={32} />
        </span>
      ) : (
        <AgentAvatar color={agent.color} icon={agent.icon} size={64} />
      )}
      <h1 className="ui-step-title">{t("readyTitle")}</h1>
      <p>{agent === undefined ? t("readyTextNone") : t("readyText", { name: agent.name })}</p>
      <div className="setup-actions">
        <Button variant="primary" icon={agent === undefined ? "plus" : "message"} onClick={openChat}>
          {agent === undefined ? t("readyCreate") : t("readyChat")}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            navigate("/");
          }}
        >
          {t("readyAgents")}
        </Button>
      </div>
      <HelpInPlace topic="privacy" />
      {later.length > 0 && <p className="page__note">{t("readyLater", { parts: later.join(", ") })}</p>}
    </section>
  );
}
