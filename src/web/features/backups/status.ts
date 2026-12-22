import type { BackupAgent } from "../../../shared/backups.ts";
import { useT } from "../../app/i18n/index.ts";
import { useAgo } from "./data.ts";
import { githubMessages } from "./github-messages.ts";
import { messages } from "./messages.ts";
import { agentKey, programName } from "./words.ts";

// One line about the backup of an agent.
export function useAgentStatus(): (agent: BackupAgent) => string {
  const t = useT(messages);
  const tGitHub = useT(githubMessages);
  const ago = useAgo();
  return (agent) => {
    const { by, program, chatsHere } = agent.protection;
    if (!agent.backup && by === "own-copy") return tGitHub("ownCopy");
    if (!agent.backup && by !== "online") return t("agentOff");
    const key = agentKey(agent);
    if (key === null) return tGitHub("ownCopy");
    const text = t(key, {
      when: agent.lastCopyAt === null ? "" : ago(agent.lastCopyAt),
      program: programName(program, t("otherProgram")),
    });
    return agent.backup && by === "online" && chatsHere && agent.problem === null
      ? `${text.replace(/\.$/, "")}. ${t("agentChatsHere")}`
      : text;
  };
}
