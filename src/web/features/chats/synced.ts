// Keeps a copy of something on the server in step, from one answer and the events after it. Each
// answer names its place in the event stream (`seq`), so no event is lost or applied twice, whatever
// comes first.
export interface Synced<T, C> {
  readonly value: T | undefined;
  readonly seq: number;
  // The changes heard while an answer is on its way. Null when none is.
  readonly heard: readonly { readonly seq: number; readonly change: C }[] | null;
}

export const notSynced = { value: undefined, seq: 0, heard: null } as const;

export type Apply<T, C> = (value: T, change: C) => T;

export function startLoad<T, C>(state: Synced<T, C>): Synced<T, C> {
  return { ...state, heard: [] };
}

export function loaded<T, C>(state: Synced<T, C>, value: T, seq: number, apply: Apply<T, C>): Synced<T, C> {
  const later = (state.heard ?? []).filter((each) => each.seq > seq);
  return {
    value: later.reduce((current, each) => apply(current, each.change), value),
    seq: later.at(-1)?.seq ?? seq,
    heard: null,
  };
}

export function heard<T, C>(state: Synced<T, C>, seq: number, change: C, apply: Apply<T, C>): Synced<T, C> {
  const kept = state.heard === null ? null : [...state.heard, { seq, change }];
  if (state.value === undefined || seq <= state.seq) return { ...state, heard: kept };
  return { value: apply(state.value, change), seq, heard: kept };
}
