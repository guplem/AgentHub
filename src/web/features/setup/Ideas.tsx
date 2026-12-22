import { useState, type ReactNode } from "react";
import type { AgentColor } from "../../../shared/agent-colors.ts";
import { setupParts, type SetupPart } from "../../../shared/setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { AgentAvatar, Icon, type IconName } from "../../app/ui/index.ts";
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

// The parts where an example helps to decide. Only these show the ideas on a phone, behind one line.
const helpful: readonly SetupPart[] = ["ai", "agent"];

// Three example agents at the side, other ones in each part. They are only to read, so they look like
// a list and not like buttons.
export function Ideas({ part }: { readonly part: SetupPart }): ReactNode {
  const t = useT(ideasMessages);
  const [open, setOpen] = useState(false);
  const turn = setupParts.indexOf(part);
  const picked = Array.from({ length: shown }, (_, index) => ideas[(turn * shown + index) % ideas.length]);
  return (
    <aside className="setup-ideas" data-phone={helpful.includes(part) ? "yes" : "no"} aria-label={t("title")}>
      <h2 className="setup-ideas__title">{t("title")}</h2>
      <button
        type="button"
        className="setup-ideas__line"
        aria-expanded={open}
        aria-controls="setup-ideas"
        onClick={() => {
          setOpen(!open);
        }}
      >
        <Icon name="chevron-right" size={18} />
        {t("see")}
      </button>
      <ul id="setup-ideas" className="setup-ideas__list" data-open={open}>
        {picked.map(
          (idea) =>
            idea !== undefined && (
              <li key={idea.key} className="setup-ideas__idea">
                <AgentAvatar color={idea.color} icon={idea.icon} size={44} />
                <span>
                  <strong>{t(idea.key)}</strong>
                  <span className="page__note">{t(`${idea.key}Text`)}</span>
                </span>
              </li>
            ),
        )}
      </ul>
    </aside>
  );
}
