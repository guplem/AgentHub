import { useState, type ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import { HelpLink } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Button, Spinner } from "../../app/ui/index.ts";
import { EnginePicker, engineProducts, EngineSetup, isReady, useEngines } from "../engines/index.tsx";
import { messages } from "./messages.ts";
import { Good, type PartProps } from "./parts.tsx";

// Part 1: choose the AI, then install it, log in and check it, one step at a time.
export function AiPart({ state, act, settle }: PartProps): ReactNode {
  const t = useT(messages);
  const engines = useEngines();
  // The person wants another AI than the one that is ready.
  const [choosing, setChoosing] = useState(false);
  if (engines.list === null)
    return engines.failed ? (
      <div className="stack" role="alert">
        <p>{t("loadFailed")}</p>
        <Button icon="refresh" onClick={engines.reload}>
          {t("retry")}
        </Button>
      </div>
    ) : (
      <Spinner />
    );
  const pick = (engine: EngineName | null): void => {
    act({ do: "engine", engine });
  };
  const { list, defaultEngine } = engines;
  const picked = list.find((info) => info.name === state.engine);
  const inUse = list.find((info) => info.name === defaultEngine);
  if (picked !== undefined)
    return (
      <div className="stack">
        <Button
          variant="ghost"
          icon="chevron-left"
          size="sm"
          className="setup-start setup-back"
          onClick={() => {
            setChoosing(true);
            pick(null);
          }}
        >
          {t("aiOther")}
        </Button>
        <EngineSetup
          engine={picked}
          defaultEngine={defaultEngine}
          onReady={() => {
            settle("done");
          }}
        />
      </div>
    );
  if (!choosing && inUse !== undefined && isReady(inUse))
    return (
      <Good title={t("aiReadyTitle", { name: engineProducts[inUse.name] })} text={t("aiReadyText")}>
        <Button
          variant="primary"
          onClick={() => {
            settle("done");
          }}
        >
          {t("goOn")}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setChoosing(true);
          }}
        >
          {t("aiOther")}
        </Button>
      </Good>
    );
  return (
    <div className="stack">
      <p>{t("aiText")}</p>
      <p className="setup-hint">{t("aiHint")}</p>
      <EnginePicker engines={list} defaultEngine={defaultEngine} onPick={pick} />
      <HelpLink topic="ai" />
      <HelpLink topic="privacy" />
    </div>
  );
}
