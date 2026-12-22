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

const answers = { newest: "checkNewest", failed: "checkFailed", installFailed: "installFailed" } as const;

function formatDay(iso: string, language: string): string {
  return new Date(iso).toLocaleDateString(language, { day: "numeric", month: "long" });
}

// The updates part of the "This computer" page: a switch, and one line with a small button.
export function UpdatesSettings({ here }: { readonly here: boolean }): ReactNode {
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
  const offered = line === "available";
  const answer = outcome === null || outcome === "looking" ? null : t(answers[outcome]);
  const usable = status.unavailable === null && here;
  // The version on offer stays in the line, so an answer then has a line of its own.
  const said =
    answer !== null && !offered
      ? answer
      : line === null || line === "failing"
        ? t("version", { version: status.current })
        : t(line, { version: status.latest ?? status.current });
  return (
    <div className="stack">
      {status.unavailable === null && (
        <Toggle
          label={t("autoUpdate")}
          description={t("autoUpdateText")}
          checked={status.auto}
          disabled={busy || !here}
          onChange={(wanted) => {
            act(api.patch("/api/updates/settings", { auto: wanted }, UpdatesStatus));
          }}
        />
      )}
      <div className="desktop-updates">
        <div className="desktop-updates__text">
          <h2 className="ui-toggle__label">{t("updates")}</h2>
          <p className="page__note" role="status">
            {said}
          </p>
        </div>
        {usable && offered && (
          <Button
            size="sm"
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
        {usable && !offered && (
          <Button
            size="sm"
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
        )}
      </div>
      {answer !== null && offered && <p role="alert">{answer}</p>}
      {line === "failing" && answer === null && (
        <div className="stack" role="alert">
          <p>
            {t(status.auto ? "failing" : "failingByHand", {
              when: formatDay(status.failingSince ?? "", language),
            })}
          </p>
          <HelpLink topic="red" />
        </div>
      )}
    </div>
  );
}
