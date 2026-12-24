import { useEffect, useState, type ReactNode } from "react";
import { UpdatesStatus } from "../../../shared/updates.ts";
import { api, useApi } from "../../app/api.ts";
import { isLocalPage } from "../../app/connection.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Dialog, Spinner } from "../../app/ui/index.ts";
import "./desktop.css";
import { messages } from "./messages.ts";
import { updateStep, type UpdateAsk } from "./update-text.ts";

const pollMs = 700;

// The end of the settings: the version in plain words, and a quiet way to look for a new one. Only the
// computer itself can change the program.
export function VersionLine(): ReactNode {
  const t = useT(messages);
  const { data: status, reload } = useApi("/api/updates/status", UpdatesStatus);
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState<UpdateAsk | null>(null);
  const [refused, setRefused] = useState(false);
  // Also after the dialog closed on an install, so the line shows the new version.
  const busy = status !== undefined && status.phase !== "idle" && status.phase !== "restart_needed";
  useEffect(() => {
    if (!open && !busy) return;
    const timer = setInterval(reload, pollMs);
    return () => {
      clearInterval(timer);
    };
  }, [open, busy, reload]);
  if (status === undefined) return null;
  const press = async (installs: boolean): Promise<void> => {
    setRefused(false);
    setAsk({ before: status.lastCheckAt, current: status.current, installs });
    try {
      await (installs
        ? api.post("/api/updates/now", {}, UpdatesStatus)
        : api.post("/api/updates/check", { install: false }, UpdatesStatus));
      reload();
    } catch {
      setRefused(true);
    }
  };
  const close = (): void => {
    setOpen(false);
  };
  const step = ask === null ? "checking" : updateStep(status, ask);
  const failed = refused || step === "checkFailed" || step === "installFailed";
  const installs = ask?.installs === true;
  // While it installs, there is nothing left to cancel.
  const choice = !failed && !installs && (step === "checking" || step === "available");
  const working = !failed && (step === "checking" || step === "installing" || step === "restarting");
  return (
    <div className="desktop-version">
      <p>{t("version", { version: status.current })}</p>
      {status.unavailable === null && isLocalPage(window.location.hostname) && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setOpen(true);
            void press(false);
          }}
        >
          {t("check")}
        </Button>
      )}
      <Dialog
        open={open}
        onClose={close}
        title={t("updates")}
        actions={
          <>
            <Button variant="ghost" onClick={close}>
              {t(choice ? "cancel" : "close")}
            </Button>
            {choice && (
              <Button variant="primary" disabled={step !== "available"} onClick={() => press(true)}>
                {t("install")}
              </Button>
            )}
            {failed && (
              <Button variant="primary" onClick={() => press(installs)}>
                {t("tryAgain")}
              </Button>
            )}
          </>
        }
      >
        <p className="desktop-version__step" role="status">
          {working && <Spinner />}
          {refused
            ? t(installs ? "updateFailed" : "checkFailed")
            : t(step, { version: status.latest ?? status.current })}
        </p>
      </Dialog>
    </div>
  );
}
