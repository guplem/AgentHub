import type { ReactNode } from "react";
import { AgentTemplateView } from "../../../../shared/agents.ts";
import { useApi } from "../../../app/api.ts";
import { useT } from "../../../app/i18n/index.ts";
import { usePreferences } from "../../../app/preferences.tsx";
import { AgentAvatar, Card, Icon } from "../../../app/ui/index.ts";
import { suggestedTemplate } from "./logic.ts";
import "./create.css";
import { messages } from "./messages.ts";

const Views = AgentTemplateView.array();

// The ready-made agent that the person does not have yet, as one card to tap. Shows nothing when
// they have them all, or when the list did not load: every other way to start is still there.
export function SuggestedAgent({
  onPick,
}: {
  readonly onPick: (template: AgentTemplateView) => void;
}): ReactNode {
  const t = useT(messages);
  const { language } = usePreferences();
  const { data } = useApi("/api/agents/templates", Views);
  const template = suggestedTemplate(data ?? []);
  const card = template?.card[language];
  if (template === null || card === undefined) return null;
  return (
    <Card
      as="button"
      className="agents-suggestion"
      onClick={() => {
        onPick(template);
      }}
    >
      <AgentAvatar color={template.color} icon={template.icon} size={44} />
      <span className="agents-suggestion__words">
        <span className="agents-suggestion__mark">{t("suggested")}</span>
        <strong>{card.name}</strong>
        <span className="page__note">{card.text}</span>
      </span>
      <Icon name="chevron-right" />
    </Card>
  );
}
