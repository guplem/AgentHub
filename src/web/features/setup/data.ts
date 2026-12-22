import { useCallback, useEffect, useState } from "react";
import { streamReset } from "../../../shared/events.ts";
import { setupChanged, SetupState, type SetupChange } from "../../../shared/setup.ts";
import { api } from "../../app/api.ts";
import { useEvent, useEventStream } from "../../app/events.tsx";

export interface Setup {
  readonly state: SetupState | undefined;
  readonly failed: boolean;
  readonly reload: () => void;
  // Saves one change. False when it was not saved.
  readonly act: (change: SetupChange) => Promise<boolean>;
}

export const readSetup = (): Promise<SetupState> => api.get("/api/setup", SetupState);

// The progress of the setup, the same on every device.
export function useSetup(): Setup {
  const [state, setState] = useState<SetupState | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(() => {
    readSetup().then(
      (value) => {
        setState(value);
        setFailed(false);
      },
      () => {
        setFailed(true);
      },
    );
  }, []);
  useEffect(reload, [reload]);
  useEvent(setupChanged, setState);
  useEventStream((envelope) => {
    if (envelope.type === streamReset.type) reload();
  });
  const act = useCallback(async (change: SetupChange): Promise<boolean> => {
    try {
      setState(await api.post("/api/setup", change, SetupState));
      return true;
    } catch {
      return false;
    }
  }, []);
  return { state, failed, reload, act };
}
