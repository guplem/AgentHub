import type { ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import type { EngineInfo } from "../../../shared/engine-setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { Card, Icon } from "../../app/ui/index.ts";
import { EngineLogo } from "./EngineLogo.tsx";
import { engineKeys, stateKey } from "./flow.ts";
import { messages } from "./messages.ts";

export interface EnginePickerProps {
  readonly engines: readonly EngineInfo[];
  readonly defaultEngine: EngineName | null;
  // An AI that the person does not know yet gets other words, such as "None yet".
  readonly names?: Readonly<Partial<Record<EngineName, { readonly name: string; readonly text: string }>>>;
  // "all" also says that an AI needs its whole setup. "news" says only what saves the person work.
  readonly states?: "all" | "news";
  readonly onPick: (name: EngineName) => void;
}

// The AIs to choose from, in one column: the logo, the name, one short line, and how each is on this
// computer.
export function EnginePicker({
  engines,
  defaultEngine,
  names = {},
  states = "all",
  onPick,
}: EnginePickerProps): ReactNode {
  const t = useT(messages);
  return (
    <div className="engine-cards" role="list">
      {engines.map((engine) => {
        const keys = engineKeys[engine.name];
        const state = stateKey(engine, defaultEngine);
        const used = state === "inUse";
        const words = names[engine.name] ?? { name: t(keys.name), text: t(keys.need) };
        return (
          <div role="listitem" key={engine.name}>
            <Card
              as="button"
              className="engine-card"
              data-engine={engine.name}
              data-used={used}
              disabled={!engine.available}
              onClick={() => {
                onPick(engine.name);
              }}
            >
              <EngineLogo engine={engine.name} size={56} />
              <span className="engine-card__words">
                <span className="engine-card__name">{words.name}</span>
                <span className="engine-card__need">{words.text}</span>
                {(states === "all" || state !== "needsSetup") && (
                  <span className={`engine-card__state${used ? " engine-card__state--used" : ""}`}>
                    {used && <Icon name="check-circle" size={18} />}
                    {t(state)}
                  </span>
                )}
              </span>
              <Icon name="chevron-right" />
            </Card>
          </div>
        );
      })}
    </div>
  );
}
