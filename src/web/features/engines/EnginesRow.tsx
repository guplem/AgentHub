import type { ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { Row } from "../../app/ui/index.ts";
import { useEngines } from "./data.ts";
import { EngineLogo } from "./EngineLogo.tsx";
import { enginePath, engineProducts, isReady } from "./health.ts";
import { messages } from "./messages.ts";

// The line of the settings: the AI that the agents use, with its logo.
export function EnginesRow({ alert }: { readonly alert: boolean }): ReactNode {
  const t = useT(messages);
  const { list, defaultEngine } = useEngines();
  const name = defaultEngine ?? list?.find(isReady)?.name ?? null;
  return (
    <Row
      area="ai"
      to={enginePath()}
      icon={name === null ? "brain" : { picture: <EngineLogo engine={name} size={36} /> }}
      title={t("title")}
      note={list === null ? null : name === null ? t("rowNone") : engineProducts[name]}
      alert={alert}
    />
  );
}
