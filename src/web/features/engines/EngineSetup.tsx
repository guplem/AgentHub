import type { ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import type { EngineInfo } from "../../../shared/engine-setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { Card, Steps } from "../../app/ui/index.ts";
import { CheckPart } from "./CheckPart.tsx";
import { partOf } from "./flow.ts";
import { InstallPart } from "./InstallPart.tsx";
import { LoginPart } from "./LoginPart.tsx";
import { messages } from "./messages.ts";

export interface EngineSetupProps {
  readonly engine: EngineInfo;
  readonly defaultEngine: EngineName | null;
  readonly onReady?: () => void;
}

const order = ["install", "login", "check"] as const;

// The setup of one engine in three numbered steps: install, log in, check. It shows the step that
// the engine's state needs, so a page reload or another device lands on the same step.
export function EngineSetup({ engine, defaultEngine, onReady }: EngineSetupProps): ReactNode {
  const t = useT(messages);
  const part = partOf(engine);
  if (part === "unavailable") return null;
  const titles = { install: t("stepInstall"), login: t("stepLogin"), check: t("stepCheck") };
  return (
    // A key per engine: another engine starts its steps fresh, with no answer of the last one.
    <Card key={engine.name}>
      <div className="stack">
        <Steps current={order.indexOf(part) + 1} total={order.length} title={titles[part]} />
        {part === "install" && <InstallPart engine={engine} />}
        {part === "login" && <LoginPart engine={engine} />}
        {part === "check" && (
          <CheckPart
            engine={engine}
            defaultEngine={defaultEngine}
            {...(onReady === undefined ? {} : { onReady })}
          />
        )}
      </div>
    </Card>
  );
}
