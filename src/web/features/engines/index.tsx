import { useEffect, useRef, useState, type ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import type { WebFeature } from "../../app/feature.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Spinner } from "../../app/ui/index.ts";
import { useEngines } from "./data.ts";
import { EnginePicker } from "./EnginePicker.tsx";
import { EngineSetup } from "./EngineSetup.tsx";
import { messages } from "./messages.ts";
import "./engines.css";

// The engine screens. The setup wizard and the settings page embed these pieces: the cards to
// choose an engine, and the numbered steps that install, log in and check one.
export { CheckPart } from "./CheckPart.tsx";
export { useEngines, type Engines } from "./data.ts";
export { EnginePicker, type EnginePickerProps } from "./EnginePicker.tsx";
export { EngineSetup, type EngineSetupProps } from "./EngineSetup.tsx";
export { InstallPart } from "./InstallPart.tsx";
export { LoginPart } from "./LoginPart.tsx";

// Choose an engine, then set it up. Used for the engine in Settings.
export function EngineChooser(): ReactNode {
  const t = useT(messages);
  const engines = useEngines();
  const [picked, setPicked] = useState<EngineName | null>(null);
  const steps = useRef<HTMLDivElement>(null);
  // On a phone the steps sit below the cards: a pick brings them into view.
  useEffect(() => {
    if (picked !== null) steps.current?.scrollIntoView({ behavior: "smooth", block: "start" });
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
  const selected = picked ?? engines.defaultEngine;
  const engine = engines.list.find((item) => item.name === selected) ?? null;
  return (
    <div className="stack">
      <h2 className="page__heading">{t("choose")}</h2>
      <EnginePicker
        engines={engines.list}
        defaultEngine={engines.defaultEngine}
        selected={selected}
        onPick={setPicked}
      />
      <div ref={steps}>
        {engine !== null && <EngineSetup engine={engine} defaultEngine={engines.defaultEngine} />}
      </div>
    </div>
  );
}

function EnginesPage(): ReactNode {
  const t = useT(messages);
  return (
    <section className="page">
      <h1 className="page__title">{t("title")}</h1>
      <p>{t("intro")}</p>
      <EngineChooser />
    </section>
  );
}

export const feature: WebFeature = {
  id: "engines",
  path: "/settings/engines",
  Page: EnginesPage,
};
