import type { ReactNode } from "react";
import { setupParts } from "../../../shared/setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, type Press } from "../../app/ui/index.ts";
import { OneScene } from "./LiveScene.tsx";
import { messages } from "./messages.ts";

// The first screen of a new setup: one sentence, one button, and what an agent does, shown and not told.
export function Welcome({ onBegin }: { readonly onBegin: Press }): ReactNode {
  const t = useT(messages);
  return (
    <section className="setup-welcome">
      <div className="setup-welcome__words">
        <h1 className="ui-step-title">{t("welcomeTitle")}</h1>
        <p>{t("welcomeText", { count: setupParts.length })}</p>
        <Button variant="primary" onClick={onBegin}>
          {t("welcomeStart")}
        </Button>
      </div>
      <OneScene />
    </section>
  );
}
