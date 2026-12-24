import type { ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import { useT } from "../../app/i18n/index.ts";
import { Row } from "../../app/ui/index.ts";
import { useEngines } from "./data.ts";
import { EngineLogo } from "./EngineLogo.tsx";
import { engineInUse, enginePath, engineProducts } from "./health.ts";
import { messages } from "./messages.ts";

// The line of the settings: the AI that the agents use, with its logo.
export function EnginesRow({
  alert,
  broken,
}: {
  readonly alert: boolean;
  // The AI that the mark is about, which may not be the one that all agents use.
  readonly broken: EngineName | null;
}): ReactNode {
  const t = useT(messages);
  const { list, defaultEngine, failed } = useEngines();
  const name = engineInUse(list, defaultEngine);
  const shown = broken ?? name;
  return (
    <Row
      area="ai"
      to={enginePath()}
      icon={shown === null ? "brain" : { picture: <EngineLogo engine={shown} size={36} /> }}
      title={t("title")}
      about={t("rowAbout")}
      note={
        list === null
          ? null
          : broken !== null
            ? t("rowBroken", { name: engineProducts[broken] })
            : name === null
              ? t("rowNone")
              : engineProducts[name]
      }
      failed={failed}
      alert={alert}
    />
  );
}
