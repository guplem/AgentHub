import { useCallback, useEffect, useRef, useState } from "react";
import { githubChanged, GitHubStatus } from "../../../shared/backups.ts";
import { streamReset } from "../../../shared/events.ts";
import { api } from "../../app/api.ts";
import { useEvent, useEventStream } from "../../app/events.tsx";

export interface GitHubLogin {
  readonly status: GitHubStatus | undefined;
  readonly connect: () => Promise<void>;
  readonly cancel: () => Promise<void>;
}

const path = "/api/backups/github";
const askAgainMs = 3_000;
const lost: GitHubStatus = { state: "failed", code: null, link: null, problem: "failed" };

// The way to GitHub as the server sees it, so every open page shows the same step.
export function useGitHub(): GitHubLogin {
  const [status, setStatus] = useState<GitHubStatus | undefined>(undefined);
  // How many news came. An answer that is older than the last one says nothing new.
  const news = useRef(0);
  const run = useCallback((request: Promise<GitHubStatus>): Promise<void> => {
    const before = news.current;
    return request.then(
      (value) => {
        if (news.current === before) setStatus(value);
      },
      () => {
        setStatus(lost);
      },
    );
  }, []);
  // A question that fails says nothing about a sign-in: keep what is known, and ask again.
  const [asked, setAsked] = useState(0);
  const load = useCallback(() => {
    setAsked((count) => count + 1);
  }, []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current = true;
    const before = news.current;
    api.get(path, GitHubStatus).then(
      (value) => {
        if (current && news.current === before) setStatus(value);
      },
      () => {
        if (current) timer = setTimeout(load, askAgainMs);
      },
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [asked, load]);
  useEvent(githubChanged, (value) => {
    news.current += 1;
    setStatus(value);
  });
  useEventStream((envelope) => {
    if (envelope.type === streamReset.type) load();
  });
  return {
    status,
    connect: () => run(api.post(`${path}/connect`, {}, GitHubStatus)),
    cancel: () => run(api.delete(`${path}/connect`, GitHubStatus)),
  };
}
