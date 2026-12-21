import type { AgentCopyProblem, PlaceProblem } from "../../../shared/backups.ts";

// A backup place cannot take copies now: the whole place waits, and tries again later.
export class PlaceFailure extends Error {
  constructor(
    readonly reason: PlaceProblem,
    // When the place itself says how long to wait, such as GitHub.
    readonly retryAfterMs: number | null = null,
  ) {
    super(reason);
  }
}

// One agent cannot be copied, but the place works for the others.
export class AgentFailure extends Error {
  constructor(readonly reason: AgentCopyProblem) {
    super(reason);
  }
}

// The work was stopped on purpose, such as when Agent Hub ends.
export class Stopped extends Error {
  constructor() {
    super("stopped");
  }
}

export function codeOf(error: unknown): string {
  return (error as NodeJS.ErrnoException | null)?.code ?? "";
}
