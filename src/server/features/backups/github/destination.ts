import type { SkippedFile } from "../../../../shared/backups.ts";
import type { ChatArchive } from "../../chats/index.ts";
import { withChats } from "../chats.ts";
import type { Destination } from "../destination.ts";
import { aboutOf, readAgent } from "../destination.ts";
import { AgentFailure, PlaceFailure } from "../problems.ts";
import { fingerprint } from "../scan.ts";
import { copyToGitHub } from "./copy.ts";
import { hasOwnRemote } from "./own-remote.ts";
import type { Remote } from "./remote.ts";

export interface GitHubDestinationOptions {
  readonly id: string;
  readonly remote: Remote;
  readonly now: () => Date;
  readonly exclude: () => readonly string[];
  readonly chats: () => ChatArchive | null;
  readonly message: (agent: string, files: number) => string;
}

// The copies in the person's private repository. GitHub keeps every version, so no daily copy is made.
export function githubDestination(options: GitHubDestinationOptions): Destination {
  const { remote } = options;
  const done = new Map<string, { mark: string; skipped: readonly SkippedFile[] }>();
  const names = new Map<string, string>();
  return {
    id: options.id,
    forget: () => {
      done.clear();
      // The repository may be a new one, which holds none of it.
      remote.sent.clear();
      remote.forget();
    },
    check: async () => {
      const found = await remote.api.repository(remote.repo.owner, remote.repo.name);
      if (found === null) throw new PlaceFailure("changed");
      // The person made it public by hand. Agents hold private things.
      if (!found.private) throw new PlaceFailure("public");
    },
    copy: async ({ agent, signal, onProgress, onCurrent }) => {
      const read = await readAgent(agent, options.exclude());
      if (await hasOwnRemote(agent.folder)) throw new AgentFailure("own-copy");
      const known = await remote.now();
      if (read.files.size === 0) {
        const copies = await remote.copies(known);
        if (copies.some((copy) => copy.record?.id === agent.id)) throw new AgentFailure("empty");
        onCurrent([]);
        return;
      }
      const scan = await withChats(read, options.chats(), agent.id);
      const mark = `${fingerprint(scan)}\0${aboutOf(agent)}`;
      const last = done.get(agent.id);
      if (last?.mark === mark) {
        onCurrent(last.skipped);
        return;
      }
      done.delete(agent.id);
      const now = options.now();
      const skipped = await copyToGitHub(remote, agent, scan, {
        signal,
        now,
        onProgress,
        message: options.message,
        names,
      });
      onCurrent(skipped);
      if (!skipped.some((file) => file.reason === "busy")) {
        done.set(agent.id, { mark, skipped });
      }
    },
  };
}
