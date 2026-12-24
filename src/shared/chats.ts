import { z } from "zod";
import { EngineName } from "./agents.ts";
import { actionKinds } from "./engine-events.ts";
import { Level } from "./levels.ts";

// A chat of an agent, as the server keeps it and the page shows it. `chat-changes.ts` holds the
// changes that both apply, so they always agree.

// The skill that the person picked for a message.
export const ChatSkill = z.object({ name: z.string().min(1).max(200), path: z.string().min(1).max(500) });
export type ChatSkill = z.infer<typeof ChatSkill>;

export const ChatMessage = z.object({
  // Made by the page, so a message that is sent twice runs once.
  id: z.string(),
  text: z.string(),
  // The paths of the attached files inside the agent's folder.
  files: z.array(z.string()),
  skill: ChatSkill.nullable(),
  // Absent: normal.
  level: Level.optional(),
  at: z.string(),
});
export type ChatMessage = z.infer<typeof ChatMessage>;

export const ChatQuestion = z.object({
  question: z.string(),
  header: z.string(),
  options: z.array(z.object({ label: z.string(), description: z.string() })),
  multiSelect: z.boolean(),
});
export type ChatQuestion = z.infer<typeof ChatQuestion>;

export const ChatAnswer = z.object({
  selected: z.array(z.number().int().nonnegative()).max(100),
  other: z.string().max(10_000).optional(),
});
export type ChatAnswer = z.infer<typeof ChatAnswer>;

// How a card for the person ended. "expired": nobody answered in time. "stopped": the turn ended first.
export const AskOutcome = z.enum(["allowed", "denied", "answered", "skipped", "expired", "stopped"]);
export type AskOutcome = z.infer<typeof AskOutcome>;

// One piece of an answer, in the order it came.
export const ChatBlock = z.discriminatedUnion("t", [
  z.object({ t: z.literal("text"), id: z.string(), text: z.string() }),
  z.object({
    t: z.literal("step"),
    id: z.string(),
    // A short line in plain words, such as "Reads notes.md".
    summary: z.string(),
    state: z.enum(["running", "done", "failed", "stopped"]),
  }),
  z.object({ t: z.literal("notice"), id: z.string(), text: z.string() }),
  // The agent wants to do something outside its folder. A null outcome waits for the person.
  z.object({
    t: z.literal("approval"),
    id: z.string(),
    summary: z.string(),
    actionKind: z.enum(actionKinds),
    outcome: AskOutcome.nullable(),
  }),
  z.object({
    t: z.literal("questions"),
    id: z.string(),
    questions: z.array(ChatQuestion),
    outcome: AskOutcome.nullable(),
    answers: z.array(ChatAnswer).nullable(),
  }),
]);
export type ChatBlock = z.infer<typeof ChatBlock>;

// Why a turn failed, so the page can say what to do next. "engine": anything else that went wrong.
// "limit": the plan of the AI is used up for now. "credit": an AI that is paid by use has no money left.
export const FailureKind = z.enum([
  "engine",
  "login",
  "limit",
  "credit",
  "no-engine",
  "folder-missing",
  "interrupted",
  "no-answer",
]);
export type FailureKind = z.infer<typeof FailureKind>;

export const TurnFailure = z.object({
  kind: FailureKind,
  // The AI program's own words, for help.
  detail: z.string(),
  // Only for "limit": when the AI works again, if it said so.
  until: z.string().optional(),
});
export type TurnFailure = z.infer<typeof TurnFailure>;

export const ChatTurn = z.object({
  id: z.string(),
  // The turn that this one tries again. Its messages are in this turn too.
  retryOf: z.string().nullable(),
  messages: z.array(ChatMessage),
  blocks: z.array(ChatBlock),
  state: z.enum(["running", "done", "stopped", "failed"]),
  failure: TurnFailure.nullable(),
  // The files that the agent made in this turn, as paths inside its folder.
  files: z.array(z.string()),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
});
export type ChatTurn = z.infer<typeof ChatTurn>;

export const Chat = z.object({
  id: z.string(),
  agentId: z.string(),
  // The agent's folder, so the chats come back when the person adds the same folder again.
  folder: z.string(),
  title: z.string(),
  createdAt: z.string(),
  lastActivityAt: z.string(),
  // The AI that holds this conversation, and its own id of it. Null until the first turn starts it.
  engine: EngineName.nullable(),
  engineSessionId: z.string().nullable(),
  turns: z.array(ChatTurn),
  // The messages that wait for the running turn to end.
  queue: z.array(ChatMessage),
  // Grows each time something new needs the person's eyes. The chat is unread while `seen` is behind.
  news: z.number().int().nonnegative(),
  seen: z.number().int().nonnegative(),
});
export type Chat = z.infer<typeof Chat>;

// What the list of chats shows.
export const ChatSummary = z.object({
  id: z.string(),
  agentId: z.string(),
  title: z.string(),
  lastActivityAt: z.string(),
  state: z.enum(["idle", "working", "needs-you", "failed"]),
  unread: z.boolean(),
});
export type ChatSummary = z.infer<typeof ChatSummary>;

// `seq` is the place in the event stream when the server read it: only later events apply on top.
export const ChatList = z.object({ chats: z.array(ChatSummary), seq: z.number().int().nonnegative() });
export type ChatList = z.infer<typeof ChatList>;

// The answer of a search in the chats of an agent.
export const FoundChats = z.object({ ids: z.array(z.string()) });
export type FoundChats = z.infer<typeof FoundChats>;

export const ChatSnapshot = z.object({ chat: Chat, seq: z.number().int().nonnegative() });
export type ChatSnapshot = z.infer<typeof ChatSnapshot>;

// The page makes the ids of chats and messages, so a message goes out again safely after a lost answer.
export const ClientId = z.string().regex(/^[a-zA-Z0-9-]{8,64}$/);

// The most files that one message can have: the photos of a class fit.
export const maxMessageFiles = 100;

export const SendMessageBody = z
  .object({
    id: ClientId,
    text: z.string().max(200_000),
    files: z.array(z.string().min(1).max(1000)).max(maxMessageFiles).default([]),
    skill: ChatSkill.nullable().default(null),
    level: Level.optional(),
    // Set on the first message of a new chat: the agent that gets the chat.
    newChatFor: z.string().nullable().default(null),
  })
  .refine((body) => body.text.trim() !== "" || body.files.length > 0 || body.skill !== null, {
    error: "The message is empty.",
  });
export type SendMessageBody = z.infer<typeof SendMessageBody>;

// The person's answer to a card. An approval takes "allow" or "deny"; questions take "answers" or "skip".
export const AskAnswerBody = z.discriminatedUnion("answer", [
  z.object({ answer: z.literal("allow"), remember: z.boolean().default(false) }),
  z.object({ answer: z.literal("deny") }),
  z.object({ answer: z.literal("answers"), answers: z.array(ChatAnswer).max(20) }),
  z.object({ answer: z.literal("skip") }),
]);
export type AskAnswerBody = z.infer<typeof AskAnswerBody>;

export const RenameChatBody = z.object({
  title: z
    .string()
    .transform((title) => title.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(1).max(120)),
});

// `level`: the person picked another one for the new try.
export const RetryBody = z.object({ turnId: z.string(), level: Level.optional() });

export const SeenBody = z.object({ news: z.number().int().nonnegative() });

export const UploadedFile = z.object({ path: z.string() });
export type UploadedFile = z.infer<typeof UploadedFile>;

// The largest file that a person can attach.
export const maxUploadBytes = 50 * 1024 * 1024;

// The reason in an error answer of the chats API. The page shows a text for each one.
// "already-answered": another device answered first. "not-now": the chat moved on, such as a retry
// of a turn that is no longer the last one, or a message that already left the queue.
export const chatErrors = [
  "chat-not-found",
  "already-answered",
  "not-now",
  "file-too-big",
  "folder-missing",
] as const;
export type ChatError = (typeof chatErrors)[number];
