import { useCallback, useEffect, useRef, useState } from "react";
import type { z } from "zod";

interface Mark {
  // The form that made this place, so the places of a form that is gone mean nothing to the next one.
  readonly form: string;
  readonly step: string;
  // How many steps the person is from the first one.
  readonly depth: number;
}

function readMark(): Mark | null {
  const state: unknown = history.state;
  if (typeof state !== "object" || state === null || !("mark" in state)) return null;
  return state.mark as Mark;
}

const keyOf = (form: string): string => `agenthub.form.${form}`;

// What the person wrote, kept as long as the browser's tab. Null when it is gone.
function readKept<F>(form: string, schema: z.ZodType<F>): F | null {
  try {
    const parsed = schema.safeParse(JSON.parse(sessionStorage.getItem(keyOf(form)) ?? "null"));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function keep(form: string, value: unknown): void {
  try {
    if (value === null) sessionStorage.removeItem(keyOf(form));
    else sessionStorage.setItem(keyOf(form), JSON.stringify(value));
  } catch {
    // The browser gives no storage: the text lives until the page closes.
  }
}

export interface StepHistory<S extends string, F> {
  readonly step: S;
  // What the person wrote or chose in all the steps.
  readonly form: F;
  readonly change: (part: Partial<F>) => void;
  readonly go: (step: S) => void;
  readonly back: () => void;
  // The form is done: takes its steps out of the browser's history, then goes on.
  readonly finish: (then: () => void) => void;
}

// The steps of one form as places in the browser's history, all with the same address. The Back of the
// browser or the phone then goes one step back. What the person wrote stays, also when they read a help
// page or load the page again, and come back.
export function useStepHistory<S extends string, F extends object>(
  first: S,
  schema: z.ZodType<F>,
  empty: F,
): StepHistory<S, F> {
  const [start] = useState(() => {
    const mark = readMark();
    const form = mark === null ? null : readKept(mark.form, schema);
    return mark === null || form === null
      ? { id: crypto.randomUUID(), step: first, depth: 0, form: empty }
      : { id: mark.form, step: mark.step as S, depth: mark.depth, form };
  });
  const [step, setStep] = useState(start.step);
  const [form, setForm] = useState(start.form);
  const latest = useRef(start.form);
  const depth = useRef(start.depth);
  const finishing = useRef(false);
  useEffect(() => {
    const mark = readMark();
    if (mark !== null && mark.form !== start.id) history.replaceState(null, "");
    const onPop = (): void => {
      if (finishing.current) return;
      const to = readMark();
      // A place of a form that is gone. There is nothing to show there.
      if (to !== null && to.form !== start.id) {
        history.back();
        return;
      }
      depth.current = to?.depth ?? 0;
      setStep((to?.step ?? first) as S);
    };
    addEventListener("popstate", onPop);
    return () => {
      removeEventListener("popstate", onPop);
      // The form went away and the address stayed, such as in the setup: its steps go too.
      if (readMark()?.form !== start.id || depth.current === 0) return;
      keep(start.id, null);
      history.go(-depth.current);
    };
  }, [first, start]);
  const change = useCallback(
    (part: Partial<F>) => {
      latest.current = { ...latest.current, ...part };
      setForm(latest.current);
      keep(start.id, latest.current);
    },
    [start],
  );
  const go = useCallback(
    (next: S) => {
      depth.current += 1;
      const mark: Mark = { form: start.id, step: next, depth: depth.current };
      history.pushState({ mark }, "");
      keep(start.id, latest.current);
      setStep(next);
    },
    [start],
  );
  const back = useCallback(() => {
    history.back();
  }, []);
  const finish = useCallback(
    (then: () => void) => {
      keep(start.id, null);
      if (depth.current === 0) {
        then();
        return;
      }
      finishing.current = true;
      addEventListener("popstate", then, { once: true });
      history.go(-depth.current);
      depth.current = 0;
    },
    [start],
  );
  return { step, form, change, go, back, finish };
}
