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
  // What the person chose, or null.
  readonly defaultEngine: EngineName | null;
  // True for the AI that the agents use, also when nobody chose it.
  readonly used?: boolean;
  // The setup wizard has picked this AI: it checks at once, uses it for the agents, and then goes on.
  // The settings page asks before each of the two, and stays.
  readonly onReady?: () => void;
}

// A real one-line turn that proves the engine works, with a clear yes or a plain error.
export function CheckPart({ engine, defaultEngine, used = false, onReady }: CheckPartProps): ReactNode {
  const t = useT(messages);
  const name = t(engineKeys[engine.name].name);
  const guided = onReady !== undefined;
  const [result, setResult] = useState<ValidateResult | "running" | null>(guided ? "running" : null);
  const [failed, setFailed] = useState(false);
  // Agent Hub uses it now, also when the event that says so is late.
  const [chosen, setChosen] = useState(false);
  // False once the person went to another AI: the check of this one then changes nothing.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  // A check takes a while, and another device may choose an AI meanwhile.
  const unchosen = useRef(false);
  useEffect(() => {
    unchosen.current = used && defaultEngine === null;
  }, [used, defaultEngine]);
  const choose = async (): Promise<void> => {
    try {
      await engineActions.setDefault(engine.name);
      setFailed(false);
      setChosen(true);
    } catch {
      setFailed(true);
    }
  };
  const run = async (): Promise<void> => {
    setResult("running");
    const answer = await engineActions
      .validate(engine.name)
      .catch((): ValidateResult => ({ ok: false, problem: "failed", detail: "" }));
    if (!here.current) return;
    // Also the one that the agents use only because it was ready first: another AI then never takes over.
    if (answer.ok && (guided || unchosen.current)) await choose();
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
  const inUse = chosen || used || defaultEngine === engine.name;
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
          {inUse && <p>{t("using", { name })}</p>}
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
