// The words that a chat gives to an engine, and the title of a chat.
import type { Chat, ChatMessage, ChatTurn } from "../../../shared/chats.ts";

function messageText(message: ChatMessage): string {
  const parts: string[] = [];
  if (message.skill !== null)
    parts.push(`Use the skill "${message.skill.name}": follow ${message.skill.path}.`);
  if (message.text.trim() !== "") parts.push(message.text.trim());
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

const maxTitle = 60;

// A chat is named after its first message, until the person renames it.
export function titleOf(message: ChatMessage): string {
  const line = message.text
    .split("\n")
    .map((each) => each.replace(/\s+/g, " ").trim())
    .find((each) => each !== "");
  if (line !== undefined) {
    if (line.length <= maxTitle) return line;
    const cut = line.slice(0, maxTitle);
    const space = cut.lastIndexOf(" ");
    return `${cut.slice(0, space > 20 ? space : maxTitle).trimEnd()}…`;
  }
  if (message.skill !== null) return skillTitle(message.skill.name);
  return message.files[0]?.split("/").at(-1) ?? "";
}

// "create-exercise" reads as "Create exercise".
function skillTitle(name: string): string {
  const words = name.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
