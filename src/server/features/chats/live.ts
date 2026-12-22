// One chat in memory, with the turn that runs in it.
import type { Chat } from "../../../shared/chats.ts";
import type { JsonStore } from "../../state/store.ts";
import type { RunningTurn } from "./turn.ts";

export interface LiveChat {
  chat: Chat;
  readonly file: JsonStore<Chat | null>;
  turn: RunningTurn | null;
  removed: boolean;
  saveTimer: ReturnType<typeof setTimeout> | null;
  // The messages that the person took back. A late copy of one does not bring it back.
  readonly takenBack: Set<string>;
  // The messages that waited when the person stopped this turn. They do not start by themselves. Null
  // while nobody stopped it.
  held: ReadonlySet<string> | null;
}

export const liveChat = (chat: Chat, file: LiveChat["file"]): LiveChat => ({
  chat,
  file,
  turn: null,
  removed: false,
  saveTimer: null,
  takenBack: new Set(),
  held: null,
});
