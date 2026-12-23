import { useCallback, useEffect, useRef, useState } from "react";
import {
  AgentDetail,
  AgentList,
  agentsChanged,
  directId,
  type Agent,
  type AgentEntry,
} from "../../../shared/agents.ts";
import { chatListed } from "../../../shared/chat-changes.ts";
import { api, ApiRequestError } from "../../app/api.ts";
import { useEvent, useEventStream } from "../../app/events.tsx";
import { streamReset } from "../../../shared/events.ts";
import type { Press } from "../../app/ui/index.ts";
import { useAgain } from "../../app/use-again.ts";

export interface AgentsState {
  readonly agents: readonly AgentEntry[] | undefined;
  readonly error: string | null;
  readonly reload: Press;
}

// The list of agents, kept fresh by the `agents.changed` event.
export function useAgents(): AgentsState {
  const [agents, setAgents] = useState<readonly AgentEntry[] | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const { version, loaded, reload } = useAgain();
  useEffect(() => {
    let current = true;
    api.get("/api/agents", AgentList).then(
      (list) => {
        if (!current) return;
        setAgents(list);
        setError(null);
        loaded();
      },
      (failure: unknown) => {
        if (!current) return;
        setError(failure instanceof Error ? failure.message : String(failure));
        loaded();
      },
    );
    return () => {
      current = false;
    };
  }, [version, loaded]);
  useEvent(agentsChanged, (data) => {
    setAgents(data.agents);
  });
  useEventStream((envelope) => {
    if (envelope.type === streamReset.type) reload();
  });
  return { agents, error, reload };
}

export interface DetailState {
  readonly detail: AgentDetail | undefined;
  // "not-found" when the agent is not in the list, else the error message.
  readonly error: string | null;
  readonly reload: Press;
  // Shows a changed agent at once, such as the answer of a saved setting.
  readonly setAgent: (agent: Agent) => void;
}

// One agent with what its folder holds. Takes the new name or colour from `agents.changed`, and
// loads again after the event stream missed events. Give the page that uses it `key={id}`, so
// another agent never shows the data of the one before.
export function useAgentDetail(id: string): DetailState {
  const [detail, setDetail] = useState<AgentDetail | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const { version, loaded, reload } = useAgain();
  useEffect(() => {
    let current = true;
    api.get(`/api/agents/${encodeURIComponent(id)}`, AgentDetail).then(
      (value) => {
        if (!current) return;
        setDetail(value);
        setError(null);
        loaded();
      },
      (failure: unknown) => {
        if (!current) return;
        setError(failure instanceof ApiRequestError ? failure.message : String(failure));
        loaded();
      },
    );
    return () => {
      current = false;
    };
  }, [id, version, loaded]);
  const setAgent = useCallback((agent: Agent) => {
    setDetail((before) => (before === undefined ? before : { ...before, agent }));
  }, []);
  useEvent(agentsChanged, (data) => {
    const entry = data.agents.find((item) => item.agent.id === id);
    if (entry !== undefined) setAgent(entry.agent);
    else if (id !== directId) setError("not-found");
  });
  // The agent may have made a panel or a skill in the turn that just ended.
  const busy = useRef(new Map<string, boolean>());
  useEvent(chatListed, (chat) => {
    if (chat.agentId !== id) return;
    const now = chat.state === "working" || chat.state === "needs-you";
    // The page may have opened in the middle of a turn, so a chat that it hears first counts too.
    const before = busy.current.get(chat.id) ?? true;
    busy.current.set(chat.id, now);
    if (before && !now) reload();
  });
  useEventStream((envelope) => {
    if (envelope.type === streamReset.type) reload();
  });
  return { detail, error, reload, setAgent };
}

// The agents that the person is removing now. Their page waits for the move to "My agents"
// instead of saying for a moment that the agent is not in the list.
export const removingAgents = new Set<string>();
