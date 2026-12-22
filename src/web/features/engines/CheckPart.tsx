import { useState, type ReactNode } from "react";
import type { EngineInfo, ValidateResult } from "../../../shared/engine-setup.ts";
import type { EngineName } from "../../../shared/engine-port.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Icon, Spinner } from "../../app/ui/index.ts";
import { engineActions } from "./data.ts";
import { engineKeys } from "./flow.ts";
import { messages } from "./messages.ts";
import { Problem } from "./Problem.tsx";

export interface CheckPartProps {
  readonly engine: EngineInfo;
  readonly defaultEngine: EngineName | null;
  // After a good check: the setup wizard goes on, the settings page stays.
  readonly onReady?: () => void;
}

// A real one-line turn that proves the engine works, with a clear yes or a plain error.
export function CheckPart({ engine, defaultEngine, onReady }: CheckPartProps): ReactNode {
  const t = useT(messages);
  const name = t(engineKeys[engine.name].name);
  const [result, setResult] = useState<ValidateResult | "running" | null>(null);
  const [failed, setFailed] = useState(false);
  const run = (): void => {
    setResult("running");
    engineActions.validate(engine.name).then(setResult, () => {
      setResult({ ok: false, problem: "failed", detail: "" });
    });
  };
  const use = (): void => {
    engineActions.setDefault(engine.name).then(
      () => {
        setFailed(false);
        onReady?.();
      },
      () => {
        setFailed(true);
      },
    );
  };
  return (
    <div className="stack">
      <h2 className="page__heading">{t("checkTitle")}</h2>
      {result === null && (
        <>
          <p>{t("checkText", { name })}</p>
          <Button variant="primary" onClick={run}>
            {t("check")}
          </Button>
        </>
      )}
      {result === "running" && (
        <p className="engine-waiting" aria-live="polite">
          <Spinner decorative />
          <span>{t("checking")}</span>
        </p>
      )}
      {result !== null && result !== "running" && result.ok && (
        <div className="stack">
          <p className="engine-ok" role="status">
            <Icon name="check-circle" size={22} />
            <span>{t("works", { name })}</span>
          </p>
          {defaultEngine === engine.name ? (
            <>
              <p>{t("using", { name })}</p>
              {onReady !== undefined && (
                <Button variant="primary" onClick={onReady}>
                  {t("goOn")}
                </Button>
              )}
            </>
          ) : (
            <Button variant="primary" onClick={use}>
              {t("useIt")}
            </Button>
          )}
          {failed && <p role="alert">{t("actionFailed")}</p>}
        </div>
      )}
      {result !== null && result !== "running" && !result.ok && (
        <Problem problem={result.problem} detail={result.detail} onRetry={run} />
      )}
    </div>
  );
}
