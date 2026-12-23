import { useCallback, useEffect, useState } from "react";
import { streamReset } from "../../../shared/events.ts";
import { setupChanged, SetupState, type SetupChange } from "../../../shared/setup.ts";
import { api } from "../../app/api.ts";
import { useEvent, useEventStream } from "../../app/events.tsx";
import type { Press } from "../../app/ui/index.ts";
import { loadSeen } from "../../app/use-again.ts";

export interface Setup {
  readonly state: SetupState | undefined;
  readonly failed: boolean;
  readonly reload: Press;
  // Saves one change. Null when it was not saved.
  readonly act: (change: SetupChange) => Promise<SetupState | null>;
}

export const readSetup = (): Promise<SetupState> => api.get("/api/setup", SetupState);

// The newer of two states: an answer can arrive after a later event.
export function newerSetup(known: SetupState | undefined, came: SetupState): SetupState {
  return known !== undefined && known.revision > came.revision ? known : came;
}

// The progress of the setup, the same on every device.
export function useSetup(): Setup {
  const [state, setState] = useState<SetupState | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const take = useCallback((came: SetupState) => {
    setState((known) => newerSetup(known, came));
  }, []);
  const reload: Press = useCallback(() => {
    return loadSeen(
      readSetup().then(
        (value) => {
          take(value);
          setFailed(false);
        },
        () => {
          setFailed(true);
        },
      ),
    );
  }, [take]);
  useEffect(() => {
    reload();
  }, [reload]);
  useEvent(setupChanged, take);
  useEventStream((envelope) => {
    if (envelope.type === streamReset.type) reload();
  });
  const act = useCallback(
    async (change: SetupChange): Promise<SetupState | null> => {
      try {
        const saved = await api.post("/api/setup", change, SetupState);
        take(saved);
        return saved;
      } catch {
        return null;
      }
    },
    [take],
  );
  return { state, failed, reload, act };
}
