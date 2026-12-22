import type { HealthProblem } from "./feature.ts";

// Whether two reports say the same, so a hook that builds a new list each time changes nothing.
export function sameProblems(a: readonly HealthProblem[], b: readonly HealthProblem[]): boolean {
  const key = (problem: HealthProblem): string =>
    JSON.stringify([problem.id, problem.to, problem.title.key, problem.text.key, problem.values ?? {}]);
  return a.length === b.length && a.every((problem, index) => key(problem) === key(b[index] ?? problem));
}

// The settings areas that a problem can belong to.
export function brokenAreas(problems: readonly HealthProblem[]): ReadonlySet<HealthProblem["area"]> {
  return new Set(problems.map((problem) => problem.area));
}
