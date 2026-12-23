import { directId } from "../../shared/agents.ts";
import type { AgentBadge } from "./feature.ts";

export const emptyBadge: AgentBadge = { unread: 0, needsYou: false, working: false, lastActivityAt: null };

type PartialBadges = Readonly<Record<string, Partial<AgentBadge>>>;

// Puts together what several features know about each agent: the unread counts add up, one
// feature at work makes the agent "working", and the latest activity wins.
export function mergeBadges(sources: readonly PartialBadges[]): Readonly<Record<string, AgentBadge>> {
  const merged: Record<string, AgentBadge> = {};
  for (const source of sources) {
    for (const [id, part] of Object.entries(source)) {
      const before = merged[id] ?? emptyBadge;
      const at = part.lastActivityAt ?? null;
      merged[id] = {
        unread: before.unread + Math.max(0, part.unread ?? 0),
        needsYou: before.needsYou || part.needsYou === true,
        working: before.working || part.working === true,
        lastActivityAt:
          at === null || (before.lastActivityAt !== null && before.lastActivityAt >= at)
            ? before.lastActivityAt
            : at,
      };
    }
  }
  return merged;
}

// The unread count of every agent together, for the navigation. The chats with no agent have their own.
export function totalUnread(badges: Readonly<Record<string, AgentBadge>>): number {
  return Object.entries(badges).reduce((sum, [id, badge]) => sum + (id === directId ? 0 : badge.unread), 0);
}
