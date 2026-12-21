// What Agent Hub is busy with right now. Features fill it: the chat marks a turn as "working" and a
// question for the person as "needs_you". The tray shows the state, and the updater waits for
// `isIdle()` so that a restart never cuts a turn off.
export type ActivityKind = "working" | "needs_you";
export type ActivityState = "idle" | ActivityKind;

export interface Activity {
  // Marks one piece of work. Returns the undo; calling it twice is harmless.
  readonly mark: (kind: ActivityKind) => () => void;
  // "needs_you" wins over "working", because the person must act.
  readonly state: () => ActivityState;
  readonly isIdle: () => boolean;
  // Called after each change of `state()`. Returns the undo.
  readonly onChange: (listener: (state: ActivityState) => void) => () => void;
}

export function createActivity(): Activity {
  const counts: Record<ActivityKind, number> = { working: 0, needs_you: 0 };
  const listeners = new Set<(state: ActivityState) => void>();
  const state = (): ActivityState =>
    counts.needs_you > 0 ? "needs_you" : counts.working > 0 ? "working" : "idle";
  const change = (kind: ActivityKind, by: number): void => {
    const before = state();
    counts[kind] += by;
    const after = state();
    if (after === before) return;
    for (const listener of listeners) {
      try {
        listener(after);
      } catch {
        // One broken listener must not stop the others or the feature that marked the work.
      }
    }
  };
  return {
    mark: (kind) => {
      change(kind, 1);
      let undone = false;
      return () => {
        if (undone) return;
        undone = true;
        change(kind, -1);
      };
    },
    state,
    isIdle: () => state() === "idle",
    onChange: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
