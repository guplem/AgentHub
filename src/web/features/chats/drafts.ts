import { useCallback, useSyncExternalStore } from "react";
import { z } from "zod";
import { ChatSkill } from "../../../shared/chats.ts";
import { Level } from "../../../shared/levels.ts";
import { skillLabel } from "../../app/names.ts";

// What the person has not sent yet: the text, the files and the skill. Kept in the browser across a
// reload. The box to write shows it, and any part of the page may add to it.
export const Draft = z.object({
  text: z.string(),
  files: z.array(z.string()),
  skill: ChatSkill.nullable().default(null),
  // Absent: that of the last message of the chat.
  level: Level.optional(),
  // Agent Hub or a panel wrote the text for the person: "first" for the one that finishes a new agent, and
  // "open" for one whose last sentence the person finishes.
  prepared: z.enum(["first", "ready", "open"]).nullable().default(null),
});
export type Draft = z.infer<typeof Draft>;

export const emptyDraft: Draft = { text: "", files: [], skill: null, prepared: null };
export type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const isEmptyDraft = (draft: Draft): boolean =>
  draft.text.trim() === "" && draft.files.length === 0 && draft.skill === null;

// Cells of a spreadsheet are on the clipboard as words and as a picture: the person wants the words.
// A copied file brings only its name.
export const pastesFiles = (names: readonly string[], words: string): boolean =>
  names.length > 0 && (words.trim() === "" || names.some((name) => words.includes(name)));

type Addition = Omit<Draft, "prepared"> & Partial<Pick<Draft, "prepared">>;

// A text that goes back to the box, such as a message that the person took back, goes after what they
// wrote there meanwhile.
export function joinDrafts(before: Draft, added: Addition): Draft {
  // The person pressed another button before they finished the sentence of the last one.
  if (added.prepared === "open" && before.prepared === "open" && before.text.trimEnd().endsWith(":")) {
    return { ...before, text: added.text };
  }
  // The box holds one skill. A second one stays as words.
  if (before.skill !== null && added.skill !== null && before.skill.path !== added.skill.path) {
    const words = [skillLabel(added.skill.name), added.text].filter((each) => each !== "").join("\n\n");
    return joinDrafts(before, { ...added, text: words, skill: null });
  }
  // The same text twice says nothing more. A text that is only part of another one still counts.
  const known = added.text === "" || `\n\n${before.text}\n\n`.includes(`\n\n${added.text}\n\n`);
  return {
    text: known ? before.text : before.text.trim() === "" ? added.text : `${before.text}\n\n${added.text}`,
    files: [...new Set([...before.files, ...added.files])],
    skill: before.skill ?? added.skill,
    ...(before.level === undefined && added.level === undefined
      ? {}
      : { level: before.level ?? added.level }),
    // Only a text that stands alone is ready to go out as it is.
    prepared: isEmptyDraft(before) ? (added.prepared ?? null) : known ? before.prepared : null,
  };
}

const keyOf = (place: string): string => `agenthub.draft.${place}`;

// Where the draft of a new chat of an agent is kept, before the chat has an id.
export const newChatDraft = (agentId: string): string => `new-${agentId}`;

function browserStorage(): DraftStorage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

export class Drafts {
  // The drafts that a box shows now. Each stays the same object until it changes, as React wants it.
  private readonly shown = new Map<string, Draft>();
  private readonly listeners = new Map<string, Set<() => void>>();

  constructor(private readonly storage: DraftStorage | null) {}

  read(place: string): Draft {
    const known = this.shown.get(place);
    if (known !== undefined) return known;
    let draft = emptyDraft;
    try {
      draft = Draft.parse(JSON.parse(this.storage?.getItem(keyOf(place)) ?? "null"));
    } catch {
      // Nothing is kept, or something else.
    }
    this.shown.set(place, draft);
    return draft;
  }

  keep(place: string, draft: Draft): void {
    this.shown.set(place, draft);
    try {
      if (draft.text === "" && draft.level === undefined && isEmptyDraft(draft))
        this.storage?.removeItem(keyOf(place));
      else this.storage?.setItem(keyOf(place), JSON.stringify(draft));
    } catch {
      // The browser gives no storage: the text lives until the page closes.
    }
    for (const listener of this.listeners.get(place) ?? []) listener();
  }

  add(place: string, added: Addition): void {
    this.keep(place, joinDrafts(this.read(place), added));
  }

  subscribe(place: string, listener: () => void): () => void {
    const all = this.listeners.get(place) ?? new Set();
    this.listeners.set(place, all.add(listener));
    return () => {
      all.delete(listener);
    };
  }

  // Another tab wrote in the browser. A box that shows a draft keeps its own text.
  changedElsewhere(key: string | null): void {
    for (const place of [...this.shown.keys()])
      if ((key === null || key === keyOf(place)) && (this.listeners.get(place)?.size ?? 0) === 0)
        this.shown.delete(place);
  }
}

let shared: Drafts | null = null;
export function drafts(): Drafts {
  if (shared === null) {
    const made = new Drafts(browserStorage());
    window.addEventListener("storage", (event) => {
      made.changedElsewhere(event.key);
    });
    shared = made;
  }
  return shared;
}

export function useDraft(place: string): Draft {
  return useSyncExternalStore(
    useCallback((listener) => drafts().subscribe(place, listener), [place]),
    () => drafts().read(place),
  );
}
