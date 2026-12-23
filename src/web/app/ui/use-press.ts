import { useCallback, useEffect, useRef, useState } from "react";

// What a press starts. When it gives a promise, the button shows a spinner until that ends.
export type Press = () => unknown;

// A quicker answer shows no spinner, so the button does not jump.
const showAfterMs = 150;

const isPromise = (value: unknown): value is Promise<unknown> => value instanceof Promise;

/** Runs the work of a press, one at a time, and tells when it takes long enough to show. */
export function usePress(): readonly [working: boolean, press: (work: Press) => void] {
  const [working, setWorking] = useState(false);
  const running = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );
  const press = useCallback((work: Press) => {
    if (running.current) return;
    const result = work();
    if (!isPromise(result)) return;
    running.current = true;
    timer.current = setTimeout(() => {
      setWorking(true);
    }, showAfterMs);
    const end = (): void => {
      clearTimeout(timer.current);
      running.current = false;
      setWorking(false);
    };
    // The one who gave the work says what failed.
    result.then(end, end);
  }, []);
  return [working, press];
}
