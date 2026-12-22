import type { AgentWarning } from "../../../shared/agents.ts";
import type { AgentBadge } from "../../app/feature.ts";

export type TileStatus =
  | { readonly kind: "missing" }
  | { readonly kind: "unread"; readonly count: number }
  | { readonly kind: "needs-you" }
  | { readonly kind: "working" }
  | { readonly kind: "activity"; readonly at: string }
  | { readonly kind: "new" }
  | { readonly kind: "unknown" };

// The line under an agent's name on its tile: a lost folder first, then a question, then what is new, then the work
// going on, then when it last did something.
// `known` is false while the page does not know yet what the agent did.
export function tileStatus(warnings: readonly AgentWarning[], badge: AgentBadge, known: boolean): TileStatus {
  if (warnings.includes("missing-folder")) return { kind: "missing" };
  if (badge.needsYou) return { kind: "needs-you" };
  if (badge.unread > 0) return { kind: "unread", count: badge.unread };
  if (badge.working) return { kind: "working" };
  if (badge.lastActivityAt !== null) return { kind: "activity", at: badge.lastActivityAt };
  return { kind: known ? "new" : "unknown" };
}
