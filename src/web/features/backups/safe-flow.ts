// The questions about a safe place, as plain data: what a folder means, and what the page offers.
import type { FolderLook, SyncProgram } from "../../../shared/protection.ts";

// "ask": only the person can tell whether a program keeps it online. "online": the agents can live
// there. "other-disk": a good place for copies. "same-disk": a copy there helps only against mistakes.
export type SafeKind = "ask" | "online" | "other-disk" | "same-disk";

// `answer` is what the person said about a program. Undefined before they do.
export function safeKind(look: FolderLook, answer: boolean | undefined): SafeKind {
  if (answer === true) return "online";
  if (look.ask && answer === undefined) return "ask";
  if (look.online !== null && answer !== false) return "online";
  return look.sameDisk ? "same-disk" : "other-disk";
}

export const safeProgram = (look: FolderLook, answer: boolean | undefined): SyncProgram =>
  answer === true ? "other" : (look.online ?? "other");

// What waits in the folder that the person picked, one thing at a time.
export type Waiting = "agents" | "copies" | null;

export function waitingIn(look: FolderLook, asked: ReadonlySet<Waiting>): Waiting {
  if (look.living.length > 0 && !asked.has("agents")) return "agents";
  if (look.copies > 0 && !asked.has("copies")) return "copies";
  return null;
}
