import { useEffect, useState, type ReactNode } from "react";
import { UpdatesStatus } from "../../../shared/updates.ts";
import { api, useApi } from "../../app/api.ts";
import { HelpLink } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { Button, Toggle, useToast } from "../../app/ui/index.ts";
import "./desktop.css";
import { computerChanged } from "./health.ts";
import { messages } from "./messages.ts";
import { checkOutcome, updateLine } from "./update-text.ts";

// While an update runs, the page asks often; else now and then.
const lookPollMs = 700;
const busyPollMs = 3_000;
const quietPollMs = 60_000;

function formatDate(iso: string, language: string): string {
  return new Date(iso).toLocaleString(language, { dateStyle: "medium", timeStyle: "short" });
}

function formatDay(iso: string, language: string): string {
  return new Date(iso).toLocaleDateString(language, { day: "numeric", month: "long" });
}

// The updates part of the "This computer" card.
export function UpdatesSettings({
  here,
  problems,
}: {
  readonly here: boolean;
  readonly problems: boolean;
}): ReactNode {
  const t = useT(messages);
  const { language } = usePreferences();
  const toast = useToast();
  const loaded = useApi("/api/updates/status", UpdatesStatus);
  const [busy, setBusy] = useState(false);
  // The last check when the person pressed the button. Null until then.
  const [asked, setAsked] = useState<{ readonly before: string | null; readonly installs: boolean } | null>(
    null,
  );
  const status = loaded.data;
  const running = status !== undefined && status.phase !== "idle" && status.phase !== "restart_needed";
  const reload = loaded.reload;
  const outcome =
    status === undefined || asked === null ? null : checkOutcome(status, asked.before, asked.installs);
  const looking = outcome === "looking";
  useEffect(() => {
    const timer = setInterval(reload, looking ? lookPollMs : running ? busyPollMs : quietPollMs);
    return () => {
      clearInterval(timer);
    };
  }, [reload, running, looking]);
  const failing = status?.failingSince ?? null;
  const auto = status?.auto;
  useEffect(computerChanged, [failing, auto]);
  if (status === undefined) return null;
  const act = (request: Promise<unknown>, failed: "saveFailed" | "updateFailed" = "saveFailed"): void => {
    setBusy(true);
    request.then(
      () => {
        setBusy(false);
        reload();
      },
      () => {
        setBusy(false);
        setAsked(null);
        toast.show("error", t(failed));
      },
    );
  };
  const line = updateLine(status, Date.now());
  const version = status.latest ?? status.current;
  const answer =
    outcome === "newest"
      ? "checkNewest"
      : outcome === "failed"
        ? "checkFailed"
        : outcome === "installFailed"
          ? "installFailed"
          : null;
  const usable = status.unavailable === null && here;
  return (
    <div className="stack">
      <h3 className="page__heading">{t("updates")}</h3>
      <p className="page__note">{t("version", { version: status.current })}</p>
      {status.unavailable === null && (
        <Toggle
          label={t("autoUpdate")}
          description={t("autoUpdateText")}
          checked={status.auto}
          disabled={busy || !here}
          onChange={(auto) => {
            act(api.patch("/api/updates/settings", { auto }, UpdatesStatus));
          }}
        />
      )}
      {/* With automatic updates off, no other part of a page tells the failure. */}
      {line === "failing" && answer === null && (problems || !status.auto) && (
        <div className="stack" role="alert">
          <p>
            {t(status.auto ? "failing" : "failingByHand", {
              when: formatDay(status.failingSince ?? "", language),
            })}
          </p>
          <HelpLink topic="red" />
        </div>
      )}
      {line !== null && line !== "failing" && (answer === null || line === "available") && (
        <p className="page__note">{t(line, { version })}</p>
      )}
      {status.unavailable === null && (
        <p className="page__note">
          {status.lastCheckAt === null
            ? t("neverChecked")
            : t("lastCheck", { when: formatDate(status.lastCheckAt, language) })}
        </p>
      )}
      {usable && (
        <>
          {answer !== null && <p role="status">{t(answer)}</p>}
          <div className="desktop-actions">
            {line === "available" && (
              <Button
                variant="primary"
                disabled={busy || looking}
                onClick={() => {
                  setAsked({ before: status.lastCheckAt, installs: true });
                  act(api.post("/api/updates/now", {}, UpdatesStatus), "updateFailed");
                }}
              >
                {t("install")}
              </Button>
            )}
            <Button
              icon="refresh"
              busy={looking}
              disabled={busy || running || status.phase === "restart_needed"}
              onClick={() => {
                setAsked({ before: status.lastCheckAt, installs: status.auto });
                act(api.post("/api/updates/check", {}, UpdatesStatus), "updateFailed");
              }}
            >
              {t(looking ? "checking" : "check")}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
