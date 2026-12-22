import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { HealthProblem, WebFeature } from "./feature.ts";
import { sameProblems } from "./health-list.ts";

// What needs the person's attention, as each feature reports it with its `useHealth` hook. The
// navigation shows a red mark, and the settings page lists each problem with its fix.

const HealthContext = createContext<Readonly<Record<string, readonly HealthProblem[]>>>({});

type UseHealth = NonNullable<WebFeature["useHealth"]>;
type Report = (id: string, problems: readonly HealthProblem[]) => void;

// Runs one feature's hook. A component of its own per feature, so each hook keeps its place.
function HealthSource({
  id,
  useHealth,
  report,
}: {
  readonly id: string;
  readonly useHealth: UseHealth;
  readonly report: Report;
}): ReactNode {
  const problems = useHealth();
  useEffect(() => {
    report(id, problems);
  }, [id, problems, report]);
  return null;
}

export function HealthProvider({
  features,
  children,
}: {
  readonly features: readonly WebFeature[];
  readonly children: ReactNode;
}): ReactNode {
  const [reports, setReports] = useState<Readonly<Record<string, readonly HealthProblem[]>>>({});
  const report = useCallback<Report>((id, problems) => {
    setReports((before) =>
      sameProblems(before[id] ?? [], problems) ? before : { ...before, [id]: problems },
    );
  }, []);
  return (
    <HealthContext value={reports}>
      {features.map(({ id, useHealth }) =>
        useHealth === undefined ? null : (
          <HealthSource key={id} id={id} useHealth={useHealth} report={report} />
        ),
      )}
      {children}
    </HealthContext>
  );
}

// Every problem now, in the order of the features.
export function useProblems(): readonly HealthProblem[] {
  const reports = useContext(HealthContext);
  return useMemo(
    () =>
      Object.keys(reports)
        .sort()
        .flatMap((id) => reports[id] ?? []),
    [reports],
  );
}
