import { useMemo } from "react";
import { AgentList, agentsChanged } from "../../../shared/agents.ts";
import { useApi } from "../../app/api.ts";
import { useEvent } from "../../app/events.tsx";
import type { HealthProblem } from "../../app/feature.ts";
import { useEngines } from "./data.ts";
import { engineProblems } from "./health.ts";

const none: readonly HealthProblem[] = [];

export function useEnginesHealth(): readonly HealthProblem[] {
  const { list, defaultEngine } = useEngines();
  const agents = useApi("/api/agents", AgentList);
  useEvent(agentsChanged, agents.reload);
  const entries = agents.data;
  return useMemo(() => {
    if (list === null) return none;
    const chosen = (entries ?? []).flatMap(({ agent }) => (agent.engine === null ? [] : [agent.engine]));
    return engineProblems(list, defaultEngine, chosen);
  }, [list, defaultEngine, entries]);
}
