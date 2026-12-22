import type { ReactNode } from "react";
import { useT } from "../../../app/i18n/index.ts";
import { AgentAvatar, Icon } from "../../../app/ui/index.ts";
import { ideas, type Idea } from "./logic.ts";
import { messages } from "./messages.ts";

// What an agent can be for, as choices to tap.
export function Ideas({
  onPick,
  onOwn,
}: {
  readonly onPick: (idea: Idea) => void;
  readonly onOwn: () => void;
}): ReactNode {
  const t = useT(messages);
  return (
    <ul className="agents-create__idea-list" aria-label={t("ideas")}>
      {ideas.map((idea) => (
        <li key={idea.key}>
          <button
            type="button"
            className="agents-create__idea"
            onClick={() => {
              onPick(idea);
            }}
          >
            <AgentAvatar color={idea.color} icon={idea.icon} />
            <span>{t(`idea${idea.key}Name`)}</span>
          </button>
        </li>
      ))}
      <li>
        <button type="button" className="agents-create__idea agents-create__idea--own" onClick={onOwn}>
          <span className="agents-create__pencil">
            <Icon name="pencil" />
          </span>
          <span>{t("own")}</span>
        </button>
      </li>
    </ul>
  );
}
