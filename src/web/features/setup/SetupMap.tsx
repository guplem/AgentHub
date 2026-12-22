import type { ReactNode } from "react";
import { setupParts, type SetupPart, type SetupState } from "../../../shared/setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { Icon, type IconName } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";

const stateKeys = { done: "stateDone", skipped: "stateSkipped", todo: "stateTodo" } as const;

const icons: Readonly<Record<SetupPart, IconName>> = {
  ai: "brain",
  agent: "bot",
  phone: "smartphone",
  backups: "shield",
  computer: "laptop",
};

// Where the person is and what is left: the five parts, each a button. A row with short names on a
// phone, a list on a wide screen.
export function SetupMap({
  state,
  current,
  onOpen,
}: {
  readonly state: SetupState;
  readonly current: SetupPart;
  readonly onOpen: (part: SetupPart) => void;
}): ReactNode {
  const t = useT(messages);
  return (
    <nav className="setup-map" aria-label={t("map")}>
      <ol className="setup-map__list">
        {setupParts.map((part, index) => {
          const progress = state.parts[part];
          return (
            <li key={part}>
              <button
                type="button"
                className="setup-map__part"
                aria-label={`${t("numbered", { number: index + 1, name: t(part) })}: ${t(stateKeys[progress])}`}
                data-state={progress}
                {...(current === part ? { "aria-current": "step" as const } : {})}
                onClick={() => {
                  onOpen(part);
                }}
              >
                <span className="setup-map__mark" aria-hidden="true">
                  <Icon name={progress === "done" ? "check" : icons[part]} size={20} />
                </span>
                <span className="setup-map__words">
                  <span className="setup-map__short">{t(`${part}Short`)}</span>
                  <span className="setup-map__name">
                    {t("numbered", { number: index + 1, name: t(part) })}
                  </span>
                  <span className="setup-map__state">{t(stateKeys[progress])}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
