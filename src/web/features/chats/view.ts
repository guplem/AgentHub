// What the chat screens show, worked out from the data with no React.
import type { Draft } from "./drafts.ts";
import type { AgentBadge } from "../../app/feature.ts";
import type { Chat, ChatBlock, ChatMessage, ChatSummary, ChatTurn } from "../../../shared/chats.ts";

type Step = Extract<ChatBlock, { t: "step" | "notice" }>;
export type Ask = Extract<ChatBlock, { t: "approval" | "questions" }>;

export type Part =
  | { readonly t: "text"; readonly id: string; readonly text: string }
  // Steps that follow each other, shown as one quiet line that opens.
  | { readonly t: "steps"; readonly id: string; readonly steps: readonly Step[] }
  | { readonly t: "ask"; readonly id: string; readonly ask: Ask };

export interface TurnView {
  readonly turn: ChatTurn;
  // The person's messages that no earlier turn showed: a retry sends the same ones again.
  readonly messages: readonly ChatMessage[];
  readonly parts: readonly Part[];
  // A later turn tried this one again, so its failure needs no words any more.
  readonly retried: boolean;
  readonly last: boolean;
}

export function partsOf(blocks: readonly ChatBlock[]): Part[] {
  const parts: Part[] = [];
  for (const block of blocks) {
    if (block.t === "text") {
      if (block.text.trim() !== "") parts.push({ t: "text", id: block.id, text: block.text });
    } else if (block.t === "approval" || block.t === "questions") {
      parts.push({ t: "ask", id: block.id, ask: block });
    } else {
      const before = parts.at(-1);
      if (before?.t === "steps") parts[parts.length - 1] = { ...before, steps: [...before.steps, block] };
      else parts.push({ t: "steps", id: block.id, steps: [block] });
    }
  }
  return parts;
}

export function turnViews(chat: Chat): TurnView[] {
  const shown = new Set<string>();
  const retried = new Set(chat.turns.map((turn) => turn.retryOf));
  return chat.turns.map((turn, index) => {
    const messages = turn.messages.filter((message) => !shown.has(message.id));
    for (const message of messages) shown.add(message.id);
    return {
      turn,
      messages,
      parts: partsOf(turn.blocks),
      retried: retried.has(turn.id),
      last: index === chat.turns.length - 1,
    };
  });
}

// Every message that the chat holds.
export function messageIds(chat: Chat): Set<string> {
  return new Set(
    [...chat.turns.flatMap((turn) => turn.messages), ...chat.queue].map((message) => message.id),
  );
}

// The card that waits for the person, or null.
export function waitingAsk(chat: Chat): Ask | null {
  for (const block of chat.turns.at(-1)?.blocks ?? [])
    if ((block.t === "approval" || block.t === "questions") && block.outcome === null) return block;
  return null;
}

const longestAnswer = 10_000;

// The question that a text in the main box answers, or null. With two questions nobody knows which one
// a text answers, and a file has no place in an answer: such a message waits instead.
export function answeredBy(ask: Ask | null, message: Draft): string | null {
  const plain = message.files.length === 0 && message.skill === null;
  const text = message.text.trim();
  return ask?.t === "questions" &&
    ask.questions.length === 1 &&
    plain &&
    text !== "" &&
    text.length <= longestAnswer
    ? ask.id
    : null;
}

// Where a conversation rests: at its end, or with a card that waits in sight from its top.
export const restingPlace = (end: number, cardTop: number | null): number =>
  Math.max(0, cardTop === null ? end : Math.min(end, cardTop));

// The step that runs now, for the line that says what the agent does.
export function currentStep(turn: ChatTurn): string | null {
  const last = turn.blocks.at(-1);
  return last?.t === "step" && last.state === "running" ? last.summary : null;
}

// "create-exercise" reads as "Create exercise".
export function skillLabel(name: string): string {
  const words = name.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const fileName = (path: string): string => path.split("/").at(-1) ?? path;

// The path inside the agent's folder that a link of an answer points at, or null. An AI also writes
// whole paths of the computer; one inside the agent's folder counts too.
export function pathInFolder(folder: string, href: string): string | null {
  let target = href.replace(/^file:\/\//i, "").split("#")[0] ?? "";
  try {
    target = decodeURIComponent(target);
  } catch {
    return null;
  }
  const slashes = (path: string): string => path.replaceAll("\\", "/");
  const windows = /^[a-z]:/i.test(folder);
  const same = (path: string): string => (windows ? slashes(path).toLowerCase() : path);
  const clean = windows ? slashes(target).replace(/^\/(?=[a-z]:)/i, "") : target;
  const root = (windows ? slashes(folder) : folder).replace(/\/+$/, "");
  const inside = same(clean).startsWith(`${same(root)}/`) ? clean.slice(root.length + 1) : clean;
  if (inside.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(inside)) return null;
  const parts = inside.split("/").filter((part) => part !== "" && part !== ".");
  return parts.length === 0 || parts.includes("..") ? null : parts.join("/");
}

// What the tiles of "My agents" show. A chat that waits for the person counts as unread, also when
// the person saw it and left.
export function badgesOf(chats: readonly ChatSummary[]): Readonly<Record<string, AgentBadge>> {
  const badges: Record<string, AgentBadge> = {};
  for (const chat of chats) {
    const before = badges[chat.agentId];
    const at = before?.lastActivityAt ?? null;
    badges[chat.agentId] = {
      unread: (before?.unread ?? 0) + (chat.unread || chat.state === "needs-you" ? 1 : 0),
      needsYou: before?.needsYou === true || chat.state === "needs-you",
      working: before?.working === true || chat.state === "working",
      lastActivityAt: at !== null && at > chat.lastActivityAt ? at : chat.lastActivityAt,
    };
  }
  return badges;
}

// The list of chats after one changed, the newest activity first.
export function withChat(chats: readonly ChatSummary[], chat: ChatSummary): ChatSummary[] {
  return [...chats.filter((each) => each.id !== chat.id), chat].sort((a, b) =>
    b.lastActivityAt.localeCompare(a.lastActivityAt),
  );
}
