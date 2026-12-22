// The states of the backups that the demo and the captures show without a full or lost disk.
import { z } from "zod";
import type { BackupPlace, BackupsView } from "../../../shared/backups.ts";

const DemoScene = z.enum(["real", "empty", "copying", "offline", "full"]);
export type DemoScene = z.infer<typeof DemoScene>;
export const DemoBody = z.object({ scene: DemoScene });

export function demoView(scene: DemoScene, view: BackupsView, now: Date): BackupsView {
  if (scene === "real") return view;
  const ago = (minutes: number): string => new Date(now.getTime() - minutes * 60_000).toISOString();
  const places = (change: Partial<BackupPlace>): BackupPlace[] =>
    view.places.map((place, index) => (index === 0 ? { ...place, ...change } : place));
  if (scene === "empty") {
    const agents = view.agents.map((agent) => ({ ...agent, lastCopyAt: null }));
    return { ...view, state: "no-place", places: [], agents, lastCopyAt: null };
  }
  if (scene === "copying") {
    const copying = { agent: view.agents[0]?.name ?? "", done: 84, total: 210 };
    return { ...view, state: "copying", places: places({ copying, waiting: true, problem: null }) };
  }
  const minutes = scene === "offline" ? 60 * 26 : 45;
  return {
    ...view,
    state: scene === "offline" ? "offline" : "problem",
    lastCopyAt: ago(minutes),
    places: places({
      problem: scene,
      needsPerson: scene === "full",
      complete: false,
      copying: null,
      waiting: true,
      trying: false,
      lastCopyAt: ago(minutes),
    }),
    agents: view.agents.map((agent) => (agent.backup ? { ...agent, lastCopyAt: ago(minutes) } : agent)),
  };
}
