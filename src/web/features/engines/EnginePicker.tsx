import type { ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import type { EngineInfo } from "../../../shared/engine-setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { Card, Icon } from "../../app/ui/index.ts";
import { engineKeys, partOf } from "./flow.ts";
import { messages } from "./messages.ts";

export interface EnginePickerProps {
  readonly engines: readonly EngineInfo[];
  readonly defaultEngine: EngineName | null;
  readonly selected?: EngineName | null;
  readonly onPick: (name: EngineName) => void;
}

// Plain cards, one per engine: its name, what you need, and whether it is ready.
export function EnginePicker({ engines, defaultEngine, selected, onPick }: EnginePickerProps): ReactNode {
  const t = useT(messages);
  return (
    <div className="engine-cards" role="list">
      {engines.map((engine) => {
        const keys = engineKeys[engine.name];
        const part = partOf(engine);
        const state =
          part === "unavailable"
            ? t("soon")
            : engine.name === defaultEngine
              ? t("inUse")
              : part === "check"
                ? t("ready")
                : t("needsSetup");
        return (
          <div role="listitem" key={engine.name}>
            <Card
              as="button"
              className={`engine-card${selected === engine.name ? " engine-card--selected" : ""}`}
              disabled={part === "unavailable"}
              aria-pressed={selected === engine.name}
              onClick={() => {
                onPick(engine.name);
              }}
            >
              <span className="engine-card__name">{t(keys.name)}</span>
              <span className="engine-card__need">{t(keys.need)}</span>
              <span className={`engine-card__state engine-card__state--${part === "check" ? "ready" : part}`}>
                {part === "check" && <Icon name="check-circle" size={18} />}
                {state}
              </span>
            </Card>
          </div>
        );
      })}
    </div>
  );
}
