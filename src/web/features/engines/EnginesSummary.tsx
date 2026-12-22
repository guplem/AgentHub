import type { ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Card, Icon } from "../../app/ui/index.ts";
import { useEngines } from "./data.ts";
import { EngineLogo } from "./EngineLogo.tsx";
import { enginePath, engineProducts, isReady } from "./health.ts";
import { messages } from "./messages.ts";

// One card for the settings page: the AI that the agents use, and the way to change it.
export function EnginesSummary(): ReactNode {
  const t = useT(messages);
  const { list, defaultEngine, failed } = useEngines();
  const name = defaultEngine ?? list?.find(isReady)?.name ?? null;
  return (
    <Card>
      <div className="stack">
        <h2 className="page__heading">{t("title")}</h2>
        {list === null && failed && <p className="page__note">{t("loadFailed")}</p>}
        {list !== null && (
          <p className="engine-now">
            {name !== null && <EngineLogo engine={name} size={40} />}
            {name === null ? t("summaryNone") : t("using", { name: engineProducts[name] })}
          </p>
        )}
        <Link to={enginePath()} className="ui-button ui-button--secondary ui-button--md">
          <Icon name="brain" size={20} />
          <span className="ui-button__text">{name === null ? t("choose") : t("summaryChange")}</span>
        </Link>
      </div>
    </Card>
  );
}
