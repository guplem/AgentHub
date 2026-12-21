import type { AgentWarning } from "../../../shared/agents.ts";
import type { AgentBadge } from "../../app/feature.ts";

export type TileStatus =
  | { readonly kind: "missing" }
  | { readonly kind: "unread"; readonly count: number }
  | { readonly kind: "working" }
  | { readonly kind: "activity"; readonly at: string }
  | { readonly kind: "ready" };

// The line under an agent's name on its tile: a lost folder first, then what is new, then the work
// going on, then when it last did something.
export function tileStatus(warnings: readonly AgentWarning[], badge: AgentBadge): TileStatus {
  if (warnings.includes("missing-folder")) return { kind: "missing" };
  if (badge.unread > 0) return { kind: "unread", count: badge.unread };
  if (badge.working) return { kind: "working" };
  if (badge.lastActivityAt !== null) return { kind: "activity", at: badge.lastActivityAt };
  return { kind: "ready" };
}
