import { useState, type ReactNode } from "react";
import type { EngineInfo } from "../../../shared/engine-setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Meanwhile, Progress, StepTitle } from "../../app/ui/index.ts";
import { engineActions } from "./data.ts";
import { engineKeys, installing } from "./flow.ts";
import { messages } from "./messages.ts";
import { Problem } from "./Problem.tsx";

// Installs the engine's program, with visible progress. A step with no percent still moves.
export function InstallPart({ engine }: { readonly engine: EngineInfo }): ReactNode {
  const t = useT(messages);
  const name = t(engineKeys[engine.name].name);
  const state = engine.install;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const start = (): void => {
    if (busy) return;
    setBusy(true);
    engineActions
      .install(engine.name)
      .then(
        () => {
          setFailed(false);
        },
        () => {
          setFailed(true);
        },
      )
      .finally(() => {
        setBusy(false);
      });
  };
  const line =
    state.phase === "downloading"
      ? state.percent === null
        ? t("downloading")
        : t("downloadingPercent", { percent: Math.round(state.percent) })
      : state.phase === "installing"
        ? t("installingNow")
        : t("checkingNow");
  return (
    <div className="stack">
      <StepTitle>
        {t(installing(engine) ? "installRuns" : state.phase === "failed" ? "installFailed" : "installTitle", {
          name,
        })}
      </StepTitle>
      {installing(engine) ? (
        <>
          <div className="stack" aria-live="polite">
            <Progress
              label={t("installProgress")}
              {...(state.phase === "downloading" && state.percent !== null
                ? { value: state.percent / 100 }
                : {})}
            />
            <p className="page__note">{line}</p>
          </div>
          <Meanwhile />
        </>
      ) : state.phase === "failed" ? (
        <Problem problem={state.problem ?? "failed"} detail={state.detail ?? ""} onRetry={start} />
      ) : (
        <>
          <p>{t("installText", { name })}</p>
          {failed && <p role="alert">{t("actionFailed")}</p>}
          <Button variant="primary" icon="download" busy={busy} onClick={start}>
            {t("install")}
          </Button>
        </>
      )}
    </div>
  );
}
