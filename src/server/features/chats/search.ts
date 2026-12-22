// Finds the chats that hold some words, in their name or in what was said.
import type { Chat, ChatBlock } from "../../../shared/chats.ts";

// Without capitals and accents, so "excursion" finds "Excursión".
const plain = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const wordsOf = (text: string): string[] =>
  plain(text)
    .split(/\s+/)
    .filter((word) => word !== "");

function wordsIn(block: ChatBlock): string[] {
  if (block.t === "text") return [block.text];
  if (block.t !== "questions") return [];
  return [
    ...block.questions.map((question) => question.question),
    // What the person picked, and what they wrote.
    ...(block.answers ?? []).flatMap((answer, index) => [
      ...answer.selected.map((option) => block.questions[index]?.options[option]?.label ?? ""),
      answer.other ?? "",
    ]),
  ];
}

function saysAll(chat: Chat, words: readonly string[]): boolean {
  const said = plain(
    [
      chat.title,
      ...chat.queue.map((message) => message.text),
      ...chat.turns.flatMap((turn) => [
        ...turn.messages.map((message) => message.text),
        ...turn.blocks.flatMap(wordsIn),
      ]),
    ].join("\n"),
  );
  return words.every((word) => said.includes(word));
}

// The ids of the chats that hold every word of a text. A chat that cannot be read is left out.
export async function searchChats(
  ids: readonly string[],
  text: string,
  read: (id: string) => Promise<Chat | null>,
): Promise<string[]> {
  const words = wordsOf(text);
  if (words.length === 0) return [];
  const found: string[] = [];
  for (const id of ids) {
    const chat = await read(id).catch(() => null);
    if (chat !== null && saysAll(chat, words)) found.push(id);
  }
  return found;
}
