import { useCallback, useEffect, useState } from "react";
import { AgentDetail, AgentList, agentsChanged, type AgentEntry } from "../../../shared/agents.ts";
import { api, ApiRequestError } from "../../app/api.ts";
import { useEvent, useEventStream } from "../../app/events.tsx";
import { streamReset } from "../../../shared/events.ts";

export interface AgentsState {
  readonly agents: readonly AgentEntry[] | undefined;
  readonly error: string | null;
  readonly reload: () => void;
}

// The list of agents, kept fresh by the `agents.changed` event.
export function useAgents(): AgentsState {
  const [agents, setAgents] = useState<readonly AgentEntry[] | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => {
    setVersion((value) => value + 1);
  }, []);
  useEffect(() => {
    let current = true;
    api.get("/api/agents", AgentList).then(
      (list) => {
        if (!current) return;
        setAgents(list);
        setError(null);
      },
      (failure: unknown) => {
        if (current) setError(failure instanceof Error ? failure.message : String(failure));
      },
    );
    return () => {
      current = false;
    };
  }, [version]);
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
  readonly reload: () => void;
}

// One agent with what its folder holds. Loads again when the list changes, so a new name or
// colour shows at once.
export function useAgentDetail(id: string): DetailState {
  const [detail, setDetail] = useState<AgentDetail | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => {
    setVersion((value) => value + 1);
  }, []);
  useEffect(() => {
    let current = true;
    api.get(`/api/agents/${encodeURIComponent(id)}`, AgentDetail).then(
      (value) => {
        if (!current) return;
        setDetail(value);
        setError(null);
      },
      (failure: unknown) => {
        if (!current) return;
        setError(failure instanceof ApiRequestError ? failure.message : String(failure));
      },
    );
    return () => {
      current = false;
    };
  }, [id, version]);
  useEvent(agentsChanged, (data) => {
    const entry = data.agents.find((item) => item.agent.id === id);
    if (entry === undefined) setError("not-found");
    else setDetail((before) => (before === undefined ? before : { ...before, agent: entry.agent }));
  });
  return { detail, error, reload };
}
