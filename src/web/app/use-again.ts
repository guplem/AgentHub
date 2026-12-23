import { useCallback, useRef, useState } from "react";
import type { Press } from "./ui/use-press.ts";

// A press on "Try again" shows its work for at least this long, or a quick failure seems like no press.
const seenMs = 600;

const seen = (): Promise<void> => new Promise((done) => setTimeout(done, seenMs));

/** Loads again, and ends when the answer came. */
export const loadSeen = (load: Promise<unknown>): Promise<unknown> => Promise.allSettled([load, seen()]);

/** For data that an effect loads: `version` starts it again, and `loaded` tells that an answer came. */
export function useAgain(): {
  readonly version: number;
  readonly loaded: () => void;
  readonly reload: Press;
} {
  const [version, setVersion] = useState(0);
  const waiting = useRef<(() => void)[]>([]);
  const loaded = useCallback(() => {
    for (const done of waiting.current.splice(0)) done();
  }, []);
  const reload = useCallback(() => {
    setVersion((value) => value + 1);
    return loadSeen(
      new Promise<void>((done) => {
        waiting.current.push(done);
      }),
    );
  }, []);
  return { version, loaded, reload };
}
