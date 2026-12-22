// What the chats need from the rest of Agent Hub. A test passes its own.
import type { Agent } from "../../../shared/agents.ts";
import type { ChatChange } from "../../../shared/chat-changes.ts";
import type { Chat, ChatSummary } from "../../../shared/chats.ts";
import type { EnginePort } from "../../../shared/engine-port.ts";
import type { JsonStore } from "../../state/store.ts";
import type { Approve, TurnLimits } from "./turn.ts";

export type NewsKind = "finished" | "needs-you" | "failed";

export interface ChatLimits extends TurnLimits {
  // The person may be looking: news waits this long for a page to show it before it goes out.
  readonly graceMs: number;
  // A running answer is saved at most this often.
  readonly saveMs: number;
}

export interface ChatDeps {
  // One file per chat. Null: the file is missing or broken.
  readonly files: {
    readonly ids: () => Promise<string[]>;
    readonly open: (id: string) => JsonStore<Chat | null>;
    readonly remove: (id: string) => Promise<void>;
  };
  // The person deleted a chat, so it goes from the backups too.
  readonly deleted: (id: string) => Promise<void>;
  readonly agents: () => Promise<readonly Agent[]>;
  readonly sameFolder: (a: string, b: string) => boolean;
  readonly folderExists: (folder: string) => Promise<boolean>;
  // The AI that runs an agent. Null when the person has not set one up.
  readonly engineFor: (agent: Agent) => Promise<EnginePort | null>;
  readonly approve: Approve;
  readonly environment: Readonly<Record<string, string>>;
  readonly publish: {
    // The place in the event stream now.
    readonly seq: () => number;
    readonly change: (chatId: string, change: ChatChange) => void;
    readonly listed: (summary: ChatSummary) => void;
    readonly removed: (id: string) => void;
  };
  readonly mark: (kind: "working" | "needs_you") => () => void;
  readonly notify: (agent: Agent, chat: ChatSummary, kind: NewsKind) => void;
  readonly now: () => Date;
  readonly newId: () => string;
  readonly limits: ChatLimits;
}
