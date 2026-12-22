import { useCallback, useEffect, useRef, useState } from "react";
import { RemoteStatus, remoteStatusChanged, type RemoteStep } from "../../../shared/remote.ts";
import { api } from "../../app/api.ts";
import { useEvent } from "../../app/events.tsx";
import { lookAfter, shouldPoll, type Look } from "./setup-steps.ts";

// While the setup is not done, the page asks Tailscale this often, so a step that the person
// finished shows at once.
const checkEveryMs = 5000;
// A press shows that Agent Hub looks for at least this long, or a quick answer seems like none.
const lookMs = 700;

export interface RemoteStatusApi {
  readonly status: RemoteStatus | undefined;
  readonly failed: boolean;
  // The person pressed "I did it" or "Try again": `look` tells what came of it.
  readonly check: () => void;
  readonly look: Look;
  readonly signIn: () => void;
  // The person does not use other devices any more.
  readonly forget: () => void;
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
  const [look, setLook] = useState<Look>("idle");
  const shown = useRef<RemoteStep | undefined>(undefined);
  const check = useCallback(() => {
    const before = shown.current;
    setLook("looking");
    const request = api.post("/api/remote/status/check", {}, RemoteStatus);
    run(request);
    void Promise.allSettled([request, new Promise((done) => setTimeout(done, lookMs))]).then(([answer]) => {
      setLook(answer.status === "fulfilled" ? lookAfter(before, answer.value.step) : "failed");
    });
  }, [run]);
  // Asks by itself, in silence.
  const poll = useCallback(() => {
    run(api.post("/api/remote/status/check", {}, RemoteStatus));
  }, [run]);
  const signIn = useCallback(() => {
    const request = api.post("/api/remote/sign-in", {}, RemoteStatus);
    setLook("looking");
    run(request);
    request.then(
      // Still refused: the page shows the same steps, so it must say so.
      ({ hint }) => {
        setLook(hint === null ? "idle" : "same");
      },
      () => {
        setLook("failed");
      },
    );
  }, [run]);
  const forget = useCallback(() => {
    run(api.post("/api/remote/forget", {}, RemoteStatus));
  }, [run]);
  useEffect(() => {
    run(api.get("/api/remote/status", RemoteStatus));
  }, [run]);
  useEvent(remoteStatusChanged, setStatus);
  const step = status?.step;
  // What a press found is about the step that it was on.
  useEffect(() => {
    shown.current = step;
    setLook("idle");
  }, [step]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (shouldPoll(step, document.hidden)) poll();
    }, checkEveryMs);
    return () => {
      clearInterval(timer);
    };
  }, [step, poll]);
  return { status, failed, check, look, signIn, forget };
}
