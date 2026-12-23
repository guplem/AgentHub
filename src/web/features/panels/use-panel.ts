import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import type { Agent } from "../../../shared/agents.ts";
import { streamReset } from "../../../shared/events.ts";
import { PanelAddress, panelsChanged } from "../../../shared/panels.ts";
import { api, ApiRequestError } from "../../app/api.ts";
import { useConnected, useEvent, useEventStream } from "../../app/events.tsx";
import type { Scale } from "../../app/scale.ts";
import type { Theme } from "../../app/theme.ts";
import type { Press } from "../../app/ui/index.ts";
import { useAgain } from "../../app/use-again.ts";

const nothing = z.undefined();

export interface PanelFrame extends PanelAddress {
  readonly theme: Theme;
}

export interface PanelState {
  // The panel to show, and the one that shows until it is ready.
  readonly frame: PanelFrame | null;
  readonly before: PanelFrame | null;
  readonly loaded: () => void;
  readonly problem: "gone" | "failed" | null;
  readonly reload: Press;
}

const close = (frame: PanelAddress | null): void => {
  if (frame !== null) api.post("/api/panels/close", { token: frame.token }, nothing).catch(() => undefined);
};

// The address of an agent's panel. It opens again when the panel's files, the theme, the sizes or
// the colour change, and when the address ended, such as after the phone slept.
export function usePanel(agent: Agent, theme: Theme, scale: Scale): PanelState {
  const [frame, setFrame] = useState<PanelFrame | null>(null);
  const [before, setBefore] = useState<PanelFrame | null>(null);
  const [problem, setProblem] = useState<PanelState["problem"]>(null);
  const { version, loaded: answered, reload } = useAgain();
  const connected = useConnected();
  const open = useRef<PanelFrame | null>(null);

  useEffect(() => {
    let current = true;
    api.post(`/api/agents/${encodeURIComponent(agent.id)}/panel`, { theme, scale }, PanelAddress).then(
      (address) => {
        if (!current) {
          close(address);
          return;
        }
        answered();
        const old = open.current;
        const next = { ...address, theme };
        open.current = next;
        setProblem(null);
        setBefore(old);
        setFrame(next);
        // What shows is loaded already, so its address may end.
        close(old);
      },
      (error: unknown) => {
        if (!current) return;
        answered();
        const gone = error instanceof ApiRequestError && error.status === 404;
        // Without the computer, the panel that shows is better than a message.
        if (gone || open.current === null) setProblem(gone ? "gone" : "failed");
      },
    );
    return () => {
      current = false;
    };
  }, [agent.id, agent.color, theme, scale, version, answered]);

  useEffect(
    () => () => {
      close(open.current);
      open.current = null;
    },
    [],
  );

  useEffect(() => {
    if (frame === null) return;
    const renew = (): void => {
      if (document.visibilityState !== "visible") return;
      api.post("/api/panels/renew", { token: frame.token }, nothing).catch((error: unknown) => {
        if (error instanceof ApiRequestError && error.status === 404) reload();
      });
    };
    const timer = setInterval(renew, frame.lifeMs / 3);
    document.addEventListener("visibilitychange", renew);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", renew);
    };
  }, [frame, reload]);

  useEvent(panelsChanged, ({ agentId }) => {
    if (agentId === agent.id) reload();
  });
  useEventStream((envelope) => {
    if (envelope.type === streamReset.type) reload();
  });
  // A panel that did not load tries again when the computer answers.
  useEffect(() => {
    if (connected && problem === "failed") reload();
  }, [connected, problem, reload]);

  return {
    frame,
    before,
    loaded: useCallback(() => {
      setBefore(null);
    }, []),
    problem,
    reload,
  };
}
