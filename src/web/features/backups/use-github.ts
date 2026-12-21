import { useCallback, useEffect, useRef, useState } from "react";
import { githubChanged, GitHubStatus } from "../../../shared/backups.ts";
import { streamReset } from "../../../shared/events.ts";
import { api } from "../../app/api.ts";
import { useEvent, useEventStream } from "../../app/events.tsx";

export interface GitHubLogin {
  readonly status: GitHubStatus | undefined;
  readonly connect: () => void;
  readonly cancel: () => void;
}

const path = "/api/backups/github";
const lost: GitHubStatus = { state: "failed", code: null, link: null, problem: "failed" };

// The way to GitHub as the server sees it, so every open page shows the same step.
export function useGitHub(): GitHubLogin {
  const [status, setStatus] = useState<GitHubStatus | undefined>(undefined);
  // How many news came. An answer that is older than the last one says nothing new.
  const news = useRef(0);
  const run = useCallback((request: Promise<GitHubStatus>) => {
    const before = news.current;
    request.then(
      (value) => {
        if (news.current === before) setStatus(value);
      },
      () => {
        setStatus(lost);
      },
    );
  }, []);
  const load = useCallback(() => {
    run(api.get(path, GitHubStatus));
  }, [run]);
  useEffect(load, [load]);
  useEvent(githubChanged, (value) => {
    news.current += 1;
    setStatus(value);
  });
  useEventStream((envelope) => {
    if (envelope.type === streamReset.type) load();
  });
  return {
    status,
    connect: () => {
      run(api.post(`${path}/connect`, {}, GitHubStatus));
    },
    cancel: () => {
      run(api.delete(`${path}/connect`, GitHubStatus));
    },
  };
}
