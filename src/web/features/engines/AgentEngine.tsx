import { useId, type ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import { useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Icon } from "../../app/ui/index.ts";
import { useEngines } from "./data.ts";
import { engineKeys, engineOrder } from "./flow.ts";
import { enginePath, engineProducts, isReady } from "./health.ts";
import { messages } from "./messages.ts";

interface Row {
  readonly engine: EngineName | null;
  readonly name: string;
  readonly text: string;
  readonly needsSetup: boolean;
}

// The AI of one agent: the same as all agents, or its own. Each one says honestly what it needs.
// Null is "the same as all my agents".
export function AgentEngine({
  value,
  onChange,
}: {
  readonly value: EngineName | null;
  readonly onChange: (engine: EngineName | null) => void;
}): ReactNode {
  const t = useT(messages);
  const id = useId();
  const { list, defaultEngine } = useEngines();
  const shared = defaultEngine ?? list?.find(isReady)?.name ?? null;
  const rows: Row[] = [
    {
      engine: null,
      name: t("agentSame"),
      text: shared === null ? t("agentSameNone") : t("agentSameNow", { name: engineProducts[shared] }),
      needsSetup: false,
    },
    ...engineOrder.map((engine) => {
      const info = list?.find((item) => item.name === engine);
      return {
        engine,
        name: t(engineKeys[engine].name),
        text: t(engineKeys[engine].need),
        needsSetup: info !== undefined && !isReady(info),
      };
    }),
  ];
  return (
    <fieldset className="engine-rows">
      <legend className="engine-rows__legend">{t("agentAi")}</legend>
      {rows.map((row, index) => {
        const key = `${id}-${String(index)}`;
        return (
          <div key={key} className="engine-row">
            <label className="engine-row__choice">
              <input
                type="radio"
                name={id}
                className="engine-row__input"
                checked={row.engine === value}
                aria-labelledby={`${key}-name`}
                aria-describedby={`${key}-text`}
                onChange={() => {
                  onChange(row.engine);
                }}
              />
              <span className="engine-row__words">
                <span id={`${key}-name`} className="engine-row__name">
                  {row.name}
                </span>
                <span id={`${key}-text`} className="page__note">
                  {row.text}
                </span>
              </span>
            </label>
            {row.needsSetup && row.engine !== null && (
              <Link
                to={enginePath(row.engine)}
                className="engine-row__setup"
                aria-label={t("prepareName", { name: row.name })}
              >
                {t("prepare")}
                <Icon name="chevron-right" size={18} />
              </Link>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}
