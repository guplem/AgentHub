import type { ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { EngineLogo } from "./EngineLogo.tsx";
import { engineKeys, engineOrder } from "./flow.ts";
import { messages } from "./messages.ts";

// What each AI needs, in one honest line each.
export function EngineNeeds(): ReactNode {
  const t = useT(messages);
  return (
    <dl className="engine-needs">
      {engineOrder.map((name) => (
        <div key={name} className="engine-needs__one">
          <EngineLogo engine={name} size={40} />
          <dt>{t(engineKeys[name].name)}</dt>
          <dd>{t(engineKeys[name].need)}</dd>
        </div>
      ))}
    </dl>
  );
}
