import { useEffect, useRef, type ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import type { PageProps, WebFeature } from "../../app/feature.ts";
import { HelpLink } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Link, useRouter } from "../../app/router.tsx";
import { Button, Disclosure, Icon, Loading } from "../../app/ui/index.ts";
import { SharedNote } from "../profiles/index.tsx";
import { useEngines, type Engines } from "./data.ts";
import { EngineLogo } from "./EngineLogo.tsx";
import { EnginePicker } from "./EnginePicker.tsx";
import { EngineSetup } from "./EngineSetup.tsx";
import { engineKeys, listed, partOf } from "./flow.ts";
import { engineInUse, engineOfRoute, enginePath } from "./health.ts";
import { messages } from "./messages.ts";
import { SignOut } from "./SignOut.tsx";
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
export { EnginesRow } from "./EnginesRow.tsx";
export { enginePath, engineProducts, isReady } from "./health.ts";
export { InstallPart } from "./InstallPart.tsx";
export { LoginPart } from "./LoginPart.tsx";

// Pi is for experts, so it waits behind one line, unless the agents use it.
function List({ engines }: { readonly engines: Engines }): ReactNode {
  const t = useT(messages);
  const { navigate } = useRouter();
  const { list, defaultEngine } = engines;
  if (engines.failed)
    return (
      <div className="stack">
        <p role="alert">{t("loadFailed")}</p>
        <Button icon="refresh" onClick={engines.reload}>
          {t("tryAgain")}
        </Button>
      </div>
    );
  if (list === null) return <Loading what="ais" />;
  const used = engineInUse(list, defaultEngine);
  const { first, more } = listed(list, used);
  const pick = (name: EngineName): void => {
    navigate(enginePath(name));
  };
  return (
    <div className="stack">
      <p>{t("intro")}</p>
      <SharedNote />
      <EnginePicker engines={first} defaultEngine={used} onPick={pick} />
      {more.length > 0 && (
        <Disclosure label={t("moreOptions")}>
          <EnginePicker engines={more} defaultEngine={used} onPick={pick} />
        </Disclosure>
      )}
      <HelpLink topic="ai" />
    </div>
  );
}

// The list of the AIs, or the steps of one, which has an address of its own.
function EnginesPage({ rest }: PageProps): ReactNode {
  const t = useT(messages);
  const engines = useEngines();
  const name = engineOfRoute(rest);
  const engine = engines.list?.find((item) => item.name === name && item.available);
  // The pressed card is gone, so the focus goes to the title of what replaced it.
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(name);
  useEffect(() => {
    if (shown.current === name) return;
    shown.current = name;
    title.current?.focus({ preventScroll: true });
  }, [name]);
  return (
    <section className="page">
      <Link to={engine === undefined ? "/settings" : enginePath()} className="page__back">
        <Icon name="chevron-left" size={18} />
        {t(engine === undefined ? "back" : "title")}
      </Link>
      <h1 ref={title} tabIndex={-1} className="page__title engine-title">
        {engine !== undefined && <EngineLogo engine={engine.name} size={44} />}
        {engine === undefined ? t("title") : t(engineKeys[engine.name].name)}
      </h1>
      {engine === undefined ? (
        <List engines={engines} />
      ) : (
        <div className="stack">
          <EngineSetup
            key={engine.name}
            engine={engine}
            defaultEngine={engines.defaultEngine}
            used={engineInUse(engines.list, engines.defaultEngine) === engine.name}
            logo={false}
          />
          {partOf(engine) === "check" && (
            <SignOut engine={engine} onDone={() => title.current?.focus({ preventScroll: true })} />
          )}
        </div>
      )}
    </section>
  );
}

export const feature: WebFeature = {
  id: "engines",
  path: "/settings/engines",
  Page: EnginesPage,
  useHealth: useEnginesHealth,
};
