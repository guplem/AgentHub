import { useCallback, useEffect, useRef, useState } from "react";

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

export interface StepHistory<S extends string> {
  readonly step: S;
  readonly go: (step: S) => void;
  readonly back: () => void;
  // The form is done: takes its steps out of the browser's history, then goes on.
  readonly finish: (then: () => void) => void;
}

// The steps of one form as places in the browser's history, all with the same address. The Back of the
// browser or the phone then goes one step back, and what the person wrote stays in the form.
export function useStepHistory<S extends string>(first: S): StepHistory<S> {
  const [step, setStep] = useState(first);
  const form = useRef("");
  const depth = useRef(0);
  const finishing = useRef(false);
  useEffect(() => {
    const mine = crypto.randomUUID();
    form.current = mine;
    // After a reload the form is empty, so it starts again here.
    if (readMark() !== null) history.replaceState(null, "");
    const onPop = (): void => {
      if (finishing.current) return;
      const mark = readMark();
      // A place of a form that a reload took away. There is nothing to show there.
      if (mark !== null && mark.form !== mine) {
        history.back();
        return;
      }
      depth.current = mark?.depth ?? 0;
      setStep((mark?.step ?? first) as S);
    };
    addEventListener("popstate", onPop);
    return () => {
      removeEventListener("popstate", onPop);
      // The form went away and the address stayed, such as in the setup: its steps go too.
      if (readMark()?.form === mine && depth.current > 0) history.go(-depth.current);
    };
  }, [first]);
  const go = useCallback((next: S) => {
    depth.current += 1;
    const mark: Mark = { form: form.current, step: next, depth: depth.current };
    history.pushState({ mark }, "");
    setStep(next);
  }, []);
  const back = useCallback(() => {
    history.back();
  }, []);
  const finish = useCallback((then: () => void) => {
    if (depth.current === 0) {
      then();
      return;
    }
    finishing.current = true;
    addEventListener("popstate", then, { once: true });
    history.go(-depth.current);
    depth.current = 0;
  }, []);
  return { step, go, back, finish };
}
