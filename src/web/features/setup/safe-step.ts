// Which screen the part about the safe place shows. Pure, so tests reach it.

// "place": where the agents live. "problem": a place that does not work. "news": the backups run.
// "home": the agents have a folder, but no backup. "github": one more copy.
export type SafeStep = "place" | "problem" | "news" | "home" | "github";

export function safeStep(now: {
  // The person answers the questions about a folder. They stay open until the last one.
  readonly asking: boolean;
  // They have seen the news about the folder, or left the folder for later.
  readonly seen: boolean;
  // GitHub can still be added.
  readonly github: boolean;
  // A sign-in to GitHub runs, also from a place that asks for it.
  readonly joining: boolean;
  // There is a backup place.
  readonly picked: boolean;
  readonly broken: boolean;
}): SafeStep {
  if (now.asking) return "place";
  if (now.joining || (now.seen && now.github)) return "github";
  if (!now.picked) return "home";
  return now.broken ? "problem" : "news";
}
