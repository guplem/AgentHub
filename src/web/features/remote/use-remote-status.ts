import { useCallback, useEffect, useState } from "react";
import { RemoteStatus, remoteStatusChanged } from "../../../shared/remote.ts";
import { api } from "../../app/api.ts";
import { useEvent } from "../../app/events.tsx";

// While the setup is not done, the page asks Tailscale this often, so a step that the person
// finished shows at once.
const checkEveryMs = 5000;

export interface RemoteStatusApi {
  readonly status: RemoteStatus | undefined;
  readonly failed: boolean;
  readonly check: () => void;
  readonly signIn: () => void;
}

export function useRemoteStatus(): RemoteStatusApi {
  const [status, setStatus] = useState<RemoteStatus | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const run = useCallback((request: Promise<RemoteStatus>) => {
    request.then(
      (value) => {
        setStatus(value);
        setFailed(false);
      },
      () => {
        setFailed(true);
      },
    );
  }, []);
  const check = useCallback(() => {
    run(api.post("/api/remote/status/check", {}, RemoteStatus));
  }, [run]);
  const signIn = useCallback(() => {
    run(api.post("/api/remote/sign-in", {}, RemoteStatus));
  }, [run]);
  useEffect(() => {
    run(api.get("/api/remote/status", RemoteStatus));
  }, [run]);
  useEvent(remoteStatusChanged, setStatus);
  const ready = status?.step === "ready";
  useEffect(() => {
    if (ready) return;
    const timer = setInterval(check, checkEveryMs);
    return () => {
      clearInterval(timer);
    };
  }, [ready, check]);
  return { status, failed, check, signIn };
}
