import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import type { EngineInfo } from "../../../shared/engine-setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Button, Icon } from "../../app/ui/index.ts";
import { useEngines } from "./data.ts";
import { EngineLogo } from "./EngineLogo.tsx";
import { engineKeys, engineOrder } from "./flow.ts";
import { enginePath, engineProducts, isReady } from "./health.ts";
import { messages } from "./messages.ts";

interface Row {
  readonly engine: EngineName | null;
  readonly name: string;
  readonly text: string;
  // The AI that its link prepares.
  readonly setup: EngineName | null;
  readonly ready: boolean | null;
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
  // The other choices wait behind a button: most agents use the same AI as the rest.
  const [open, setOpen] = useState(false);
  // The button goes away when it opens the list, so the focus goes to the AI in use.
  const rowsRef = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (open) rowsRef.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
  }, [open]);
  const { list, defaultEngine, failed, reload } = useEngines();
  const shared = defaultEngine ?? list?.find(isReady)?.name ?? null;
  const sharedInfo = list?.find((item) => item.name === shared);
  // Null while the list loads: say nothing that may be wrong.
  const readyOf = (info: EngineInfo | undefined): boolean | null => (list === null ? null : isReady(info));
  const rows: Row[] = [
    {
      engine: null,
      setup: shared,
      name: t("agentSame"),
      text:
        list === null
          ? "…"
          : shared === null
            ? t("agentSameNone")
            : t("agentSameNow", { name: engineProducts[shared] }),
      ready: readyOf(sharedInfo),
    },
    ...engineOrder.map((engine) => {
      const info = list?.find((item) => item.name === engine);
      return {
        engine,
        setup: engine,
        name: t(engineKeys[engine].name),
        text: t(engineKeys[engine].need),
        ready: readyOf(info),
      };
    }),
  ];
  return (
    <fieldset ref={rowsRef} className="engine-rows">
      <legend className="engine-rows__legend">{t("agentAi")}</legend>
      {failed && list === null && (
        <div className="stack" role="alert">
          <p>{t("loadFailed")}</p>
          <Button size="sm" icon="refresh" onClick={reload}>
            {t("tryAgain")}
          </Button>
        </div>
      )}
      {rows.map((row, index) => {
        if (!open && row.engine !== value) return null;
        const key = `${id}-${String(index)}`;
        return (
          <div key={key} className={open ? "engine-row" : "engine-row engine-row--only"}>
            <label className="engine-row__choice">
              {open && (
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
              )}
              {row.setup !== null && <EngineLogo engine={row.setup} size={40} />}
              <span className="engine-row__words">
                <span id={`${key}-name`} className="engine-row__name">
                  {row.name}
                </span>
                {/* What an AI needs helps to choose one, not to read which one it is. */}
                {(open || row.engine === null || row.ready === false) && (
                  <span id={`${key}-text`} className="page__note">
                    {row.text}
                  </span>
                )}
              </span>
            </label>
            <div className="engine-row__end">
              {row.ready === true && (
                <span className="engine-row__ready">
                  <Icon name="check" size={18} />
                  {t("ready")}
                </span>
              )}
              {row.ready === false && (
                <Link
                  to={enginePath(row.setup ?? undefined)}
                  className="engine-row__setup"
                  aria-label={t("prepareName", { name: row.name })}
                >
                  {t("prepare")}
                  <Icon name="chevron-right" size={18} />
                </Link>
              )}
              {!open && (
                <Button
                  size="sm"
                  onClick={() => {
                    setOpen(true);
                  }}
                >
                  {t("other")}
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </fieldset>
  );
}
