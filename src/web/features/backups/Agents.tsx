import { useState, type ReactNode } from "react";
import { Agent } from "../../../shared/agents.ts";
import { BackupsView, historyDayChoices, type BackupAgent } from "../../../shared/backups.ts";
import { api } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { AgentAvatar, Choice, Toggle, useToast } from "../../app/ui/index.ts";
import { useAgo } from "./data.ts";
import { githubMessages } from "./github-messages.ts";
import { fileLabel } from "./words.ts";
import { messages } from "./messages.ts";

// Files with passwords stay here on purpose, which is not the same as "not yet".
function skippedKey(files: BackupAgent["skipped"]): "skippedSecret" | "skippedOne" | "skippedMany" {
  if (files.every((file) => file.reason === "secret")) return "skippedSecret";
  return files.length === 1 ? "skippedOne" : "skippedMany";
}

function AgentRow({
  agent,
  enabled,
  onSwitch,
}: {
  readonly agent: BackupAgent;
  readonly enabled: boolean;
  readonly onSwitch: (on: boolean) => void;
}): ReactNode {
  const t = useT(messages);
  const tGitHub = useT(githubMessages);
  const ago = useAgo();
  const status = !agent.backup
    ? t("agentOff")
    : agent.problem !== null
      ? t(`agent-${agent.problem}`)
      : agent.lastCopyAt === null
        ? agent.ownCopy
          ? tGitHub("ownCopy")
          : t("agentNever")
        : t("agentCopied", { when: ago(agent.lastCopyAt) });
  return (
    <li className="backups-agent">
      <AgentAvatar color={agent.color} icon={agent.icon} />
      <div className="backups-agent__main">
        <Toggle
          label={agent.name}
          description={status}
          checked={agent.backup}
          disabled={!enabled}
          onChange={onSwitch}
        />
        {agent.skipped.length > 0 && (
          <details className="backups-agent__skipped">
            <summary>{t(skippedKey(agent.skipped), { count: agent.skipped.length })}</summary>
            <ul>
              {agent.skipped.map((file) => (
                <li key={file.path}>
                  {t(`skipped-${file.reason}`, { path: fileLabel(file.path, t("aChat")) })}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </li>
  );
}

// The general switch, one switch per agent, and how long the daily copies stay.
export function BackupChoices({
  view,
  onChange,
}: {
  readonly view: BackupsView;
  readonly onChange: (view: BackupsView) => void;
}): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  // The switch follows the finger at once; the server's answer confirms it.
  const [pending, setPending] = useState<Readonly<Record<string, boolean>>>({});
  const change = (body: { enabled?: boolean; historyDays?: number }): void => {
    api.patch("/api/backups", body, BackupsView).then(onChange, () => {
      toast.show("error", t("failed"));
    });
  };
  const switchAgent = async (id: string, backup: boolean): Promise<void> => {
    setPending((before) => ({ ...before, [id]: backup }));
    try {
      await api.patch(`/api/agents/${encodeURIComponent(id)}`, { backup }, Agent);
      onChange(await api.get("/api/backups", BackupsView));
    } catch {
      toast.show("error", t("failed"));
    }
    setPending(({ [id]: _done, ...rest }) => rest);
  };
  const days = [...new Set([...historyDayChoices, view.historyDays])].sort((a, b) => a - b);
  return (
    <div className="stack">
      <Toggle
        label={t("general")}
        description={t("generalText")}
        checked={view.enabled}
        onChange={(enabled) => {
          change({ enabled });
        }}
      />
      {view.agents.length > 0 && (
        <ul className="backups-agents">
          {view.agents.map((agent) => (
            <AgentRow
              key={agent.id}
              agent={{ ...agent, backup: pending[agent.id] ?? agent.backup }}
              enabled={view.enabled}
              onSwitch={(on) => void switchAgent(agent.id, on)}
            />
          ))}
        </ul>
      )}
      <Choice
        label={t("history")}
        items={days.map((count) => ({ id: String(count), label: t("days", { count }) }))}
        value={String(view.historyDays)}
        onChange={(id) => {
          change({ historyDays: Number(id) });
        }}
      />
    </div>
  );
}
