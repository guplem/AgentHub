import { useEffect, useRef, useState, type ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import type { PageProps, WebFeature } from "../../app/feature.ts";
import { HelpLink } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Button, Icon, Spinner } from "../../app/ui/index.ts";
import { useEngines } from "./data.ts";
import { EnginePicker } from "./EnginePicker.tsx";
import { EngineSetup } from "./EngineSetup.tsx";
import { engineOfRoute } from "./health.ts";
import { messages } from "./messages.ts";
import { useEnginesHealth } from "./use-health.ts";
import "./engines.css";

// The engine screens. The setup wizard and the settings page embed these pieces: the cards to
// choose an engine, and the numbered steps that install, log in and check one.
export { AgentEngine } from "./AgentEngine.tsx";
export { CheckPart } from "./CheckPart.tsx";
export { useEngines, type Engines } from "./data.ts";
export { EngineLogo } from "./EngineLogo.tsx";
export { EngineNeeds } from "./EngineNeeds.tsx";
export { EnginePicker, type EnginePickerProps } from "./EnginePicker.tsx";
export { EngineSetup, type EngineSetupProps } from "./EngineSetup.tsx";
export { EnginesSummary } from "./EnginesSummary.tsx";
export { enginePath, engineProducts, isReady } from "./health.ts";
export { InstallPart } from "./InstallPart.tsx";
export { LoginPart } from "./LoginPart.tsx";

// Choose an engine, then only its own steps, with the way back to the list. `start` opens one
// engine's steps.
function EngineChooser({ start }: { readonly start: EngineName | null }): ReactNode {
  const t = useT(messages);
  const engines = useEngines();
  const [picked, setPicked] = useState<EngineName | null>(start);
  const pick = (name: EngineName | null): void => {
    setPicked(name);
  };
  // The pressed button is gone, so the focus and the eye go to the start of what replaced it.
  const place = useRef<HTMLDivElement>(null);
  const shown = useRef(picked);
  useEffect(() => {
    if (shown.current === picked) return;
    shown.current = picked;
    place.current?.focus({ preventScroll: true });
    scrollTo({ top: 0 });
  }, [picked]);
  if (engines.failed) {
    return (
      <div className="stack">
        <p role="alert">{t("loadFailed")}</p>
        <Button variant="secondary" icon="refresh" onClick={engines.reload}>
          {t("tryAgain")}
        </Button>
      </div>
    );
  }
  if (engines.list === null) return <Spinner />;
  const engine = engines.list.find((item) => item.name === picked && item.available);
  if (engine !== undefined)
    return (
      <div ref={place} tabIndex={-1} className="stack engine-place">
        <Button
          variant="ghost"
          size="sm"
          icon="chevron-left"
          className="engine-back"
          onClick={() => {
            pick(null);
          }}
        >
          {t("other")}
        </Button>
        <EngineSetup engine={engine} defaultEngine={engines.defaultEngine} />
      </div>
    );
  return (
    <div ref={place} tabIndex={-1} className="stack engine-place">
      <p>{t("intro")}</p>
      <EnginePicker engines={engines.list} defaultEngine={engines.defaultEngine} onPick={pick} />
      <HelpLink topic="ai" />
    </div>
  );
}

function EnginesPage({ rest }: PageProps): ReactNode {
  const t = useT(messages);
  return (
    <section className="page">
      <Link to="/settings" className="page__back">
        <Icon name="chevron-left" size={18} />
        {t("back")}
      </Link>
      <h1 className="page__title">{t("title")}</h1>
      <EngineChooser key={rest} start={engineOfRoute(rest)} />
    </section>
  );
}

export const feature: WebFeature = {
  id: "engines",
  path: "/settings/engines",
  Page: EnginesPage,
  useHealth: useEnginesHealth,
};
