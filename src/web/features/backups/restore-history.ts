import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { FoundAgent, RestoreSource } from "../../../shared/backups.ts";
import { goBack, type RestoreChoices } from "./restore-flow.ts";

// What this page keeps in an entry of the browser's history: the answers so far, and how many entries
// of the restore come before.
const Entry = z.object({
  restore: z.object({
    depth: z.number().int().min(1),
    source: RestoreSource.nullable(),
    agent: FoundAgent.nullable(),
    // Missing until the person picks. Null is the newest copy.
    day: z.string().nullable().optional(),
  }),
});

function entryNow(): { readonly choices: RestoreChoices; readonly depth: number } | null {
  const parsed = Entry.safeParse(history.state);
  if (!parsed.success) return null;
  const { depth, source, agent, day } = parsed.data.restore;
  return { depth, choices: { source, agent, day } };
}

export interface RestoreHistory {
  readonly choices: RestoreChoices;
  // One more answer: the browser's Back takes it away.
  readonly answer: (choices: RestoreChoices) => void;
  readonly back: () => void;
  // Starts again from the first question.
  readonly reset: (choices: RestoreChoices) => void;
  // The restore runs. Its questions leave the history, so Back goes to the page before them.
  readonly close: () => void;
}

// The answers of a restore, one entry of the browser's history each, so that Back goes one step.
export function useRestoreHistory(first: RestoreChoices): RestoreHistory {
  const [choices, setChoices] = useState(() => entryNow()?.choices ?? first);
  const start = useRef(first);
  const closing = useRef(false);
  const close = useCallback(() => {
    const entry = entryNow();
    if (entry === null) return;
    closing.current = true;
    history.go(-entry.depth);
  }, []);
  useEffect(() => {
    const onPop = (): void => {
      if (closing.current) closing.current = false;
      else setChoices(entryNow()?.choices ?? start.current);
    };
    addEventListener("popstate", onPop);
    return () => {
      removeEventListener("popstate", onPop);
      // The page around it goes on at the same address, such as the setup.
      const entry = entryNow();
      if (entry !== null) history.go(-entry.depth);
    };
  }, []);
  return {
    choices,
    answer: (next) => {
      const depth = (entryNow()?.depth ?? 0) + 1;
      history.pushState({ restore: { depth, ...next } }, "");
      setChoices(next);
    },
    back: () => {
      if (entryNow() === null) setChoices(goBack);
      else history.back();
    },
    reset: (next) => {
      close();
      setChoices(next);
    },
    close,
  };
}
