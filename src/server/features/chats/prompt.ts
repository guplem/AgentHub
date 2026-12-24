// The words that a chat gives to an engine.
import type { Chat, ChatMessage, ChatTurn } from "../../../shared/chats.ts";

const procedureNote =
  "(Note from Agent Hub: when the person speaks of one of your procedures, they mean a skill. To make one, write `skills/<short-name>/SKILL.md` in this folder, with `name` and `description` at the top and the steps below, in the person's language. To change one, edit the skill that you have.)";

function messageText(message: ChatMessage): string {
  const parts: string[] = [];
  if (message.skill !== null)
    parts.push(`Use the skill "${message.skill.name}": follow ${message.skill.path}.`);
  if (message.text.trim() !== "") parts.push(message.text.trim());
  // The app says "procedure" to the person. An agent whose folder came from elsewhere may not know the word.
  if (/\bproced(?:ures?|imientos?|iments?)\b/i.test(message.text)) parts.push(procedureNote);
  if (message.files.length > 0)
    parts.push(["Attached files, in this folder:", ...message.files.map((file) => `- ${file}`)].join("\n"));
  return parts.join("\n\n");
}

function answerText(turn: ChatTurn): string {
  return turn.blocks.flatMap((block) => (block.t === "text" ? [block.text.trim()] : [])).join("\n\n");
}

// The longest earlier conversation that goes to an engine that does not know it. The newest part stays.
const maxHistory = 40_000;

// What was said before, for an engine that does not hold this conversation, such as after the
// person changed the agent's AI. Leaves out the messages that the new turn sends again.
function historyText(chat: Chat, sending: ReadonlySet<string>): string {
  const told = new Set<string>();
  const lines: string[] = [];
  for (const turn of chat.turns) {
    for (const message of turn.messages) {
      if (sending.has(message.id) || told.has(message.id)) continue;
      told.add(message.id);
      lines.push(`Person: ${messageText(message)}`);
    }
    const answer = answerText(turn);
    if (answer !== "" && !turn.messages.some((message) => sending.has(message.id)))
      lines.push(`You: ${answer}`);
  }
  return lines.join("\n\n").slice(-maxHistory);
}

// The messages of the last turns that ended before the engine did anything: it may never have heard them.
function unheard(chat: Chat, sending: ReadonlySet<string>): ChatMessage[] {
  const found = new Map<string, ChatMessage>();
  for (const turn of [...chat.turns].reverse()) {
    if (turn.state === "running") continue;
    if (turn.state === "done" || turn.blocks.length > 0) break;
    for (const message of [...turn.messages].reverse())
      if (!sending.has(message.id)) found.set(message.id, message);
  }
  return [...found.values()].reverse();
}

export function promptOf(chat: Chat, messages: readonly ChatMessage[], engineKnowsChat: boolean): string {
  const sending = new Set(messages.map((message) => message.id));
  if (engineKnowsChat) return [...unheard(chat, sending), ...messages].map(messageText).join("\n\n");
  const now = messages.map(messageText).join("\n\n");
  const before = historyText(chat, sending);
  if (before === "") return now;
  return `This conversation started before. What was said so far:\n\n${before}\n\n---\n\nThe new message:\n\n${now}`;
}
