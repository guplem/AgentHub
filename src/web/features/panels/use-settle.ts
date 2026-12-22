import { useEffect, useMemo, useRef } from "react";

// A panel is ready when it says no new height for this long after its load, and at last after `mostMs`.
const quietMs = 200;
const mostMs = 2_000;

export interface Settle {
  readonly loaded: () => void;
  readonly height: (height: number) => void;
}

// Waits until a new panel, which loads behind the one that shows, has its data on the screen. Then
// calls `done` with its last height. With nothing to wait behind, the first load is ready at once.
export function useSettle(waiting: boolean, done: (height: number | null) => void): Settle {
  const latest = useRef({ waiting, done });
  useEffect(() => {
    latest.current = { waiting, done };
  });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );
  return useMemo(() => {
    let height: number | null = null;
    let loadedAt: number | null = null;
    const finish = (): void => {
      const told = height;
      height = null;
      loadedAt = null;
      latest.current.done(told);
    };
    const wait = (): void => {
      if (loadedAt === null) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(finish, Math.min(quietMs, Math.max(0, loadedAt + mostMs - Date.now())));
    };
    return {
      loaded: () => {
        loadedAt = Date.now();
        if (latest.current.waiting) wait();
        else finish();
      },
      height: (told) => {
        height = told;
        wait();
      },
    };
  }, []);
}
