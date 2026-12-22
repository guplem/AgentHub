import { useEffect, useRef, useState, type ReactNode } from "react";
import type { EngineInfo, ValidateResult } from "../../../shared/engine-setup.ts";
import type { EngineName } from "../../../shared/engine-port.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Meanwhile, Progress, StepTitle } from "../../app/ui/index.ts";
import { engineActions } from "./data.ts";
import { engineKeys } from "./flow.ts";
import { messages } from "./messages.ts";
import { Problem } from "./Problem.tsx";

export interface CheckPartProps {
  readonly engine: EngineInfo;
  readonly defaultEngine: EngineName | null;
  // The setup wizard has picked this AI: it checks at once, uses it for the agents, and then goes on.
  // The settings page asks before each of the two, and stays.
  readonly onReady?: () => void;
}

// A real one-line turn that proves the engine works, with a clear yes or a plain error.
export function CheckPart({ engine, defaultEngine, onReady }: CheckPartProps): ReactNode {
  const t = useT(messages);
  const name = t(engineKeys[engine.name].name);
  const guided = onReady !== undefined;
  const [result, setResult] = useState<ValidateResult | "running" | null>(guided ? "running" : null);
  const [failed, setFailed] = useState(false);
  const choose = async (): Promise<boolean> => {
    try {
      await engineActions.setDefault(engine.name);
      setFailed(false);
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  };
  const run = async (): Promise<void> => {
    setResult("running");
    const answer = await engineActions
      .validate(engine.name)
      .catch((): ValidateResult => ({ ok: false, problem: "failed", detail: "" }));
    if (guided && answer.ok) await choose();
    setResult(answer);
  };
  // One check per visit, also when React mounts twice.
  const started = useRef(false);
  useEffect(() => {
    if (!guided || started.current) return;
    started.current = true;
    void run();
  });
  const ok = result !== null && result !== "running" && result.ok;
  const inUse = defaultEngine === engine.name;
  return (
    <div className="stack">
      <StepTitle>
        {result === "running"
          ? t("checkRuns", { name })
          : ok
            ? t("works", { name })
            : t(result === null ? "checkTitle" : "checkFailed", { name })}
      </StepTitle>
      {result === null && (
        <>
          <p>{t("checkText", { name })}</p>
          <Button variant="primary" onClick={() => void run()}>
            {t("check")}
          </Button>
        </>
      )}
      {result === "running" && (
        <>
          <Progress label={t("checking")} />
          <Meanwhile />
        </>
      )}
      {ok && (
        <div className="stack engine-works" role="status">
          {inUse && <p>{t("using", { name })}</p>}
          {!inUse && (!guided || failed) && (
            <Button variant="primary" onClick={() => void choose()}>
              {t("useIt")}
            </Button>
          )}
          {inUse && guided && (
            <Button variant="primary" onClick={onReady}>
              {t("goOn")}
            </Button>
          )}
          {failed && <p role="alert">{t("actionFailed")}</p>}
        </div>
      )}
      {result !== null && result !== "running" && !result.ok && (
        <Problem problem={result.problem} detail={result.detail} onRetry={() => void run()} />
      )}
    </div>
  );
}
