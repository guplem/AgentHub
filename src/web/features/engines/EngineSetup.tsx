import { useState, type ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import type { EngineInfo } from "../../../shared/engine-setup.ts";
import { Button, StepCard, Steps, type Press } from "../../app/ui/index.ts";
import { CheckPart } from "./CheckPart.tsx";
import { EngineLogo } from "./EngineLogo.tsx";
import { engineActions } from "./data.ts";
import { partOf } from "./flow.ts";
import { InstallPart } from "./InstallPart.tsx";
import { LoginPart } from "./LoginPart.tsx";

export interface EngineSetupProps {
  readonly engine: EngineInfo;
  readonly defaultEngine: EngineName | null;
  // True for the AI that the agents use, also when nobody chose it.
  readonly used?: boolean;
  readonly onReady?: Press;
  // False where the page shows the logo already.
  readonly logo?: boolean;
  // The way to another AI, below the step. It also ends a login that runs.
  readonly other?: { readonly label: string; readonly onPress: Press };
}

const order = ["install", "login", "check"] as const;

// The setup of one engine in three numbered steps: install, log in, check. It shows the step that
// the engine's state needs, so a page reload or another device lands on the same step.
export function EngineSetup({
  engine,
  defaultEngine,
  used = false,
  onReady,
  other,
  logo = true,
}: EngineSetupProps): ReactNode {
  const part = partOf(engine);
  // An AI that was ready when the person opened its page has no steps left. The setup always counts.
  const [wasReady] = useState(part === "check" && onReady === undefined);
  if (part === "unavailable") return null;
  return (
    // A key per engine: another engine starts its steps fresh, with no answer of the last one.
    <StepCard key={engine.name}>
      <div className="stack">
        {!(wasReady && part === "check") && <Steps current={order.indexOf(part) + 1} total={order.length} />}
        {logo && <EngineLogo engine={engine.name} />}
        {part === "install" && <InstallPart engine={engine} />}
        {part === "login" && <LoginPart engine={engine} cancels={other === undefined} />}
        {part === "check" && (
          <CheckPart
            engine={engine}
            defaultEngine={defaultEngine}
            used={used}
            {...(onReady === undefined ? {} : { onReady })}
          />
        )}
        {other !== undefined && (
          <Button
            variant="ghost"
            icon="chevron-left"
            onClick={() => {
              if (part === "login") void engineActions.cancelLogin(engine.name).catch(() => undefined);
              return other.onPress();
            }}
          >
            {other.label}
          </Button>
        )}
      </div>
    </StepCard>
  );
}
