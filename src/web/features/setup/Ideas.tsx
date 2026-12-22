import type { ReactNode } from "react";
import type { AgentColor } from "../../../shared/agent-colors.ts";
import { useT } from "../../app/i18n/index.ts";
import { AgentTile, type IconName } from "../../app/ui/index.ts";
import { ideasMessages } from "./ideas-messages.ts";

const ideas = [
  { key: "class", icon: "graduation-cap", color: "blue" },
  { key: "recipes", icon: "chef-hat", color: "orange" },
  { key: "invoices", icon: "receipt", color: "purple" },
  { key: "gym", icon: "dumbbell", color: "green" },
  { key: "exams", icon: "book", color: "teal" },
  { key: "bracelets", icon: "gem", color: "pink" },
  { key: "appointments", icon: "calendar", color: "yellow" },
] as const satisfies readonly { key: string; icon: IconName; color: AgentColor }[];

const shown = 3;

// Three example agents at the side, other ones in each part.
export function Ideas({ turn }: { readonly turn: number }): ReactNode {
  const t = useT(ideasMessages);
  const picked = Array.from({ length: shown }, (_, index) => ideas[(turn * shown + index) % ideas.length]);
  return (
    <aside className="setup-ideas" aria-labelledby="setup-ideas">
      <h2 id="setup-ideas" className="setup-ideas__title">
        {t("title")}
      </h2>
      <div className="setup-ideas__list">
        {picked.map(
          (idea) =>
            idea !== undefined && (
              <AgentTile
                key={idea.key}
                name={t(idea.key)}
                color={idea.color}
                icon={idea.icon}
                status={t(`${idea.key}Text`)}
              />
            ),
        )}
      </div>
    </aside>
  );
}
