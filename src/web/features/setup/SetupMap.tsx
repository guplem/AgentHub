import type { ReactNode } from "react";
import { setupParts, type SetupPart, type SetupState } from "../../../shared/setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { Icon } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";

const stateKeys = { done: "stateDone", skipped: "stateSkipped", todo: "stateTodo" } as const;

// Where the person is and what is left: the five parts, each a button. A thin line on a phone, and a
// quiet list at the edge of a wide screen.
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
      <ol>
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
                  {progress === "done" ? <Icon name="check" size={16} /> : index + 1}
                </span>
                <span className="setup-map__name">{t(`${part}Short`)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
