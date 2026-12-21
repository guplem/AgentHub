import { z } from "zod";
import {
  AskOutcome,
  Chat,
  ChatAnswer,
  ChatBlock,
  ChatMessage,
  ChatSummary,
  ChatTurn,
  TurnFailure,
  type ChatSummary as Summary,
} from "./chats.ts";
import { defineEvent } from "./events.ts";

// Every change of a chat is one of these. The server applies it to its copy and sends it to the
// pages, and each page applies it to its own copy with the same `applyChange`.
export const ChatChange = z.discriminatedUnion("t", [
  z.object({ t: z.literal("turn-started"), turn: ChatTurn }),
  // More text at the end of a text block. Makes the block when it is new.
  z.object({ t: z.literal("text-added"), turnId: z.string(), blockId: z.string(), text: z.string() }),
  // A new block, or a new version of one.
  z.object({ t: z.literal("block"), turnId: z.string(), block: ChatBlock }),
  z.object({
    t: z.literal("turn-ended"),
    turnId: z.string(),
    state: z.enum(["done", "stopped", "failed"]),
    failure: TurnFailure.nullable(),
    files: z.array(z.string()),
    at: z.string(),
  }),
  z.object({
    t: z.literal("answered"),
    turnId: z.string(),
    askId: z.string(),
    outcome: AskOutcome,
    answers: z.array(ChatAnswer).nullable(),
  }),
  z.object({ t: z.literal("queue"), queue: z.array(ChatMessage) }),
  z.object({
    t: z.literal("fields"),
    fields: Chat.pick({
      title: true,
      agentId: true,
      engine: true,
      engineSessionId: true,
      lastActivityAt: true,
      news: true,
      seen: true,
    }).partial(),
  }),
]);
export type ChatChange = z.infer<typeof ChatChange>;

function inTurn(chat: Chat, turnId: string, change: (turn: ChatTurn) => ChatTurn): Chat {
  return { ...chat, turns: chat.turns.map((turn) => (turn.id === turnId ? change(turn) : turn)) };
}

// Puts a block in its place, or at the end when it is new.
function withBlock(turn: ChatTurn, block: ChatBlock): ChatTurn {
  const known = turn.blocks.some((each) => each.id === block.id);
  const blocks = known
    ? turn.blocks.map((each) => (each.id === block.id ? block : each))
    : [...turn.blocks, block];
  return { ...turn, blocks };
}

// Nothing in a turn that ended still runs or waits.
function settled(block: ChatBlock): ChatBlock {
  if (block.t === "step" && block.state === "running") return { ...block, state: "stopped" };
  if ((block.t === "approval" || block.t === "questions") && block.outcome === null)
    return { ...block, outcome: "stopped" };
  return block;
}

export function applyChange(chat: Chat, change: ChatChange): Chat {
  switch (change.t) {
    case "turn-started":
      return { ...chat, turns: [...chat.turns.filter((turn) => turn.id !== change.turn.id), change.turn] };
    case "text-added":
      return inTurn(chat, change.turnId, (turn) => {
        const before = turn.blocks.find((block) => block.id === change.blockId);
        const text = (before?.t === "text" ? before.text : "") + change.text;
        return withBlock(turn, { t: "text", id: change.blockId, text });
      });
    case "block":
      return inTurn(chat, change.turnId, (turn) => withBlock(turn, change.block));
    case "answered":
      return inTurn(chat, change.turnId, (turn) => ({
        ...turn,
        blocks: turn.blocks.map((block) => {
          if (block.id !== change.askId) return block;
          if (block.t === "approval") return { ...block, outcome: change.outcome };
          if (block.t === "questions") return { ...block, outcome: change.outcome, answers: change.answers };
          return block;
        }),
      }));
    case "turn-ended":
      return inTurn(chat, change.turnId, (turn) => ({
        ...turn,
        state: change.state,
        failure: change.failure,
        files: change.files,
        endedAt: change.at,
        blocks: turn.blocks.map(settled),
      }));
    case "queue":
      return { ...chat, queue: change.queue };
    case "fields":
      return { ...chat, ...change.fields } as Chat;
  }
}

// A block that waits for the person.
export function isWaiting(block: ChatBlock): boolean {
  return (block.t === "approval" || block.t === "questions") && block.outcome === null;
}

export function summaryOf(chat: Chat): Summary {
  const last = chat.turns.at(-1);
  const state =
    last?.state === "running"
      ? last.blocks.some(isWaiting)
        ? "needs-you"
        : "working"
      : last?.state === "failed"
        ? "failed"
        : "idle";
  return {
    id: chat.id,
    agentId: chat.agentId,
    title: chat.title,
    lastActivityAt: chat.lastActivityAt,
    state,
    unread: chat.news > chat.seen,
  };
}

// One change of one chat, for the pages that show it.
export const chatUpdated = defineEvent("chats.updated", z.object({ chatId: z.string(), change: ChatChange }));
// A line of the list of chats is new or different.
export const chatListed = defineEvent("chats.listed", ChatSummary);
export const chatRemoved = defineEvent("chats.removed", z.object({ id: z.string() }));
