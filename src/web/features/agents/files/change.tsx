import type { ReactNode } from "react";
import type { Agent, AgentLayout } from "../../../../shared/agents.ts";
import { useFeatures } from "../../../app/agents-context.tsx";
import { useT } from "../../../app/i18n/index.ts";
import { useRouter } from "../../../app/router.tsx";
import { Button } from "../../../app/ui/index.ts";
import { changeMessages } from "./change-messages.ts";
import { changeOf, type Change } from "./logic.ts";

// Opens a new chat with a text that the person finishes. The agent makes the change, never the page.
function useAsk(agent: Agent): (what: Change | "new-skill") => void {
  const t = useT(changeMessages);
  const features = useFeatures();
  const { navigate } = useRouter();
  return (what) => {
    const text =
      what === "new-skill"
        ? t("askNewSkill")
        : what.part === "skills"
          ? t("askSkill", { name: what.name })
          : t(({ about: "askAbout", memory: "askMemory", panel: "askPanel" } as const)[what.part]);
    const to = features.map((feature) => feature.agent?.openChat?.(agent.id, text) ?? null).find(Boolean);
    if (to !== null && to !== undefined) navigate(to);
  };
}

export function NewSkill({ agent }: { readonly agent: Agent }): ReactNode {
  const t = useT(changeMessages);
  const ask = useAsk(agent);
  return (
    <div className="actions">
      <Button
        icon="plus"
        onClick={() => {
          ask("new-skill");
        }}
      >
        {t("newSkill")}
      </Button>
    </div>
  );
}

// The way to change one part of the agent: a pencil in a row, or a button on its own page. Nothing for a
// file that is no part of the agent, such as a result.
export function ChangeButton({
  agent,
  layout,
  path,
  name,
}: {
  readonly agent: Agent;
  readonly layout: AgentLayout;
  readonly path: string;
  // The name of the row that the pencil stands in.
  readonly name?: string;
}): ReactNode {
  const t = useT(changeMessages);
  const ask = useAsk(agent);
  const change = changeOf(path, layout);
  if (change === null) return null;
  const press = (): void => {
    ask(change);
  };
  return name === undefined ? (
    <Button icon="pencil" onClick={press}>
      {t("change")}
    </Button>
  ) : (
    <Button iconOnly variant="ghost" icon="pencil" label={t("changeNamed", { name })} onClick={press} />
  );
}
