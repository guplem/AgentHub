import type { ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import type { EngineInfo } from "../../../shared/engine-setup.ts";
import type { HealthProblem } from "../../app/feature.ts";
import { useT } from "../../app/i18n/index.ts";
import { Row } from "../../app/ui/index.ts";
import { useEngines } from "./data.ts";
import { EngineLogo } from "./EngineLogo.tsx";
import { enginePath, engineProducts, isReady } from "./health.ts";
import { messages } from "./messages.ts";
import { useEnginesHealth } from "./use-health.ts";

const engineOf = (problem: HealthProblem | undefined, list: readonly EngineInfo[]): EngineName | null =>
  list.find((info) => problem?.to === enginePath(info.name))?.name ?? null;

// The line of the settings: the AI that the agents use, with its logo.
export function EnginesRow({ alert }: { readonly alert: boolean }): ReactNode {
  const t = useT(messages);
  const { list, defaultEngine, failed } = useEngines();
  const name = defaultEngine ?? list?.find(isReady)?.name ?? null;
  // The mark is about one AI, which may not be the one that all agents use.
  const [broken] = useEnginesHealth();
  const bad = alert && list !== null ? engineOf(broken, list) : null;
  const shown = bad ?? name;
  return (
    <Row
      area="ai"
      to={enginePath()}
      icon={shown === null ? "brain" : { picture: <EngineLogo engine={shown} size={36} /> }}
      title={t("title")}
      note={
        list === null
          ? null
          : bad !== null
            ? t("rowBroken", { name: engineProducts[bad] })
            : name === null
              ? t("rowNone")
              : engineProducts[name]
      }
      failed={failed}
      alert={alert}
    />
  );
}
