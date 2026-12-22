import { z } from "zod";

// The text and files that the person has not sent yet, kept in the browser across a reload.
export const Draft = z.object({ text: z.string(), files: z.array(z.string()) });
export type Draft = z.infer<typeof Draft>;

export const emptyDraft: Draft = { text: "", files: [] };
export type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const keyOf = (place: string): string => `agenthub.draft.${place}`;

// Where the draft of a new chat of an agent is kept, before the chat has an id.
export const newChatDraft = (agentId: string): string => `new-${agentId}`;

export function readDraft(place: string, storage: DraftStorage = localStorage): Draft {
  try {
    return Draft.parse(JSON.parse(storage.getItem(keyOf(place)) ?? "null"));
  } catch {
    return emptyDraft;
  }
}

export function keepDraft(place: string, draft: Draft, storage: DraftStorage = localStorage): void {
  try {
    if (draft.text === "" && draft.files.length === 0) storage.removeItem(keyOf(place));
    else storage.setItem(keyOf(place), JSON.stringify(draft));
  } catch {
    // The browser gives no storage: the text lives until the page closes.
  }
}

// Puts a prepared text in the draft of a place. What the person wrote there stays, before it.
export function addToDraft(place: string, text: string, storage: DraftStorage = localStorage): void {
  const draft = readDraft(place, storage);
  if (draft.text.includes(text)) return;
  keepDraft(place, { ...draft, text: draft.text.trim() === "" ? text : `${draft.text}\n\n${text}` }, storage);
}
