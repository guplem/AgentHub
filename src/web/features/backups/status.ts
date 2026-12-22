import type { BackupAgent } from "../../../shared/backups.ts";
import { useT } from "../../app/i18n/index.ts";
import { useAgo } from "./data.ts";
import { githubMessages } from "./github-messages.ts";
import { messages } from "./messages.ts";
import { agentKey, programName } from "./words.ts";

// The same words without the time, for a page that tells it already.
const withoutTime: Partial<
  Record<ReturnType<typeof agentKey> & string, "agentOnline" | "agentSameDiskOnly">
> = {
  agentOnlineCopied: "agentOnline",
  agentSameDisk: "agentSameDiskOnly",
};

// One line about the backup of an agent.
// `shown`: the time of the last copy that the page says already. Then the line of an agent with
// nothing else to tell is null.
export function useAgentStatus(shown: string | null = null): (agent: BackupAgent) => string | null {
  const t = useT(messages);
  const tGitHub = useT(githubMessages);
  const ago = useAgo();
  return (agent) => {
    const { by, program, chatsHere } = agent.protection;
    if (!agent.backup && by === "own-copy") return tGitHub("ownCopy");
    if (!agent.backup && by !== "online") return t("agentOff");
    const key = agentKey(agent);
    if (key === null) return tGitHub("ownCopy");
    const told = shown !== null && agent.lastCopyAt !== null && ago(agent.lastCopyAt) === shown;
    if (told && key === "agentCopied") return null;
    const text = t(told ? (withoutTime[key] ?? key) : key, {
      when: agent.lastCopyAt === null ? "" : ago(agent.lastCopyAt),
      program: programName(program, t("otherProgram")),
    });
    return agent.backup && by === "online" && chatsHere && agent.problem === null
      ? `${text.replace(/\.$/, "")}. ${t("agentChatsHere")}`
      : text;
  };
}
