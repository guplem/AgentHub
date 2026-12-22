import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { emptyBadge, mergeBadges } from "./agent-badges.ts";
import type { AgentBadge, AgentExtension, WebFeature } from "./feature.ts";

const FeaturesContext = createContext<readonly WebFeature[]>([]);
const BadgesContext = createContext<Readonly<Record<string, AgentBadge>>>({});
const BadgesKnownContext = createContext(false);

type UseBadges = NonNullable<AgentExtension["useBadges"]>;
type Report = (id: string, badges: ReturnType<UseBadges>) => void;

// Runs one feature's badge hook and reports what it gives. A component of its own per feature, so
// each hook keeps its place among the hooks.
function BadgeSource({
  id,
  useBadges,
  report,
}: {
  id: string;
  useBadges: UseBadges;
  report: Report;
}): ReactNode {
  const badges = useBadges();
  useEffect(() => {
    report(id, badges);
  }, [id, badges, report]);
  return null;
}

// Gives every part of the page the list of features (for the agent tabs, side lists and hooks of
// other features) and the badges of each agent.
export function AgentExtensionsProvider({
  features,
  children,
}: {
  readonly features: readonly WebFeature[];
  readonly children: ReactNode;
}): ReactNode {
  const [reports, setReports] = useState<Readonly<Record<string, ReturnType<UseBadges>>>>({});
  const report = useCallback<Report>((id, badges) => {
    setReports((before) =>
      JSON.stringify(before[id]) === JSON.stringify(badges) ? before : { ...before, [id]: badges },
    );
  }, []);
  const badges = useMemo(
    () => mergeBadges(Object.values(reports).filter((report) => report !== null)),
    [reports],
  );
  const known = features.every(
    (feature) => feature.agent?.useBadges === undefined || (reports[feature.id] ?? null) !== null,
  );
  const sources = features.flatMap((feature) =>
    feature.agent?.useBadges === undefined
      ? []
      : [
          <BadgeSource
            key={feature.id}
            id={feature.id}
            useBadges={feature.agent.useBadges}
            report={report}
          />,
        ],
  );
  return (
    <FeaturesContext value={features}>
      <BadgesContext value={badges}>
        <BadgesKnownContext value={known}>
          {sources}
          {children}
        </BadgesKnownContext>
      </BadgesContext>
    </FeaturesContext>
  );
}

// Every web feature, in the order of the registry.
export function useFeatures(): readonly WebFeature[] {
  return useContext(FeaturesContext);
}

// What the features know about each agent: unread, working, last activity.
export function useAgentBadges(): Readonly<Record<string, AgentBadge>> {
  return useContext(BadgesContext);
}

// False until every feature told what it knows. An agent with no badge is then not yet a new one.
export function useBadgesKnown(): boolean {
  return useContext(BadgesKnownContext);
}

export function useAgentBadge(agentId: string): AgentBadge {
  return useContext(BadgesContext)[agentId] ?? emptyBadge;
}
