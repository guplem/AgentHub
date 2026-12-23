import { useCallback, useEffect, useState, type ReactNode } from "react";
import { PairingStarted, PairingState } from "../../../shared/remote.ts";
import { api } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Card, Icon, Spinner } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";
import { runPairing, type PairingView } from "./pairing-flow.ts";

const place = {
  start: () => api.post("/api/remote/pairing", {}, PairingStarted),
  claim: (id: string, secret: string) =>
    api.post(`/api/remote/pairing/${encodeURIComponent(id)}/claim`, { secret }, PairingState),
  sleep: (ms: number) =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    }),
  now: () => Date.now(),
};

function Ended({ view, onRetry }: { readonly view: PairingView; readonly onRetry: () => void }): ReactNode {
  const t = useT(messages);
  const failed = view.kind === "failed";
  const title =
    view.kind === "denied"
      ? t("pairDeniedTitle")
      : view.kind === "expired"
        ? t("pairExpiredTitle")
        : t("pairFailedTitle");
  const text =
    view.kind === "denied"
      ? t("pairDeniedText")
      : view.kind === "expired"
        ? t("pairExpiredText")
        : view.kind === "failed" && view.reason === "too_many"
          ? t("pairTooMany")
          : t("pairUnreachableText");
  return (
    <div className="stack" role="alert">
      <h2 className="page__heading">{title}</h2>
      <p>{text}</p>
      <Button variant="primary" icon="arrow-right" onClick={onRetry}>
        {failed ? t("checkRetry") : t("pairNewCode")}
      </Button>
    </div>
  );
}

// The screen of a device that is not paired yet: a code, and what to do on the computer.
export function PairingScreen({
  onPaired,
  removed,
  profile,
}: {
  readonly onPaired: () => void;
  // The device could use the app until now: say why it must pair again.
  readonly removed: boolean;
  // Whose Agent Hub it is, while several people share this one.
  readonly profile: string | undefined;
}): ReactNode {
  const t = useT(messages);
  const [view, setView] = useState<PairingView>({ kind: "starting" });
  const [round, setRound] = useState(0);
  const retry = useCallback(() => {
    setRound((value) => value + 1);
  }, []);
  useEffect(() => {
    let cancelled = false;
    void runPairing({ ...place, onView: setView }, () => cancelled).then((paired) => {
      if (paired && !cancelled) onPaired();
    });
    return () => {
      cancelled = true;
    };
  }, [round, onPaired]);
  return (
    <main className="remote-pairing">
      <Card className="remote-pairing__card">
        <div className="stack">
          <span className="remote-pairing__icon">
            <Icon name="smartphone" size={32} />
          </span>
          <h1 className="page__title">{t("pairTitle")}</h1>
          <p className="page__note">{removed ? t("pairRemoved") : t("pairIntro")}</p>
          {view.kind === "starting" && (
            <p className="remote-busy" role="status">
              <Spinner />
              {t("pairStarting")}
            </p>
          )}
          {view.kind === "waiting" && (
            <>
              <p className="remote-code">
                <span className="remote-code__label">{t("pairCodeLabel")}</span>
                <span className="remote-code__value" data-testid="pairing-code">
                  {view.code}
                </span>
              </p>
              <ol className="remote-steps">
                <li>
                  {profile === undefined ? t("pairStepComputer") : t("pairStepProfile", { name: profile })}
                </li>
                <li>{t("pairStepAllow")}</li>
              </ol>
              <p className="remote-busy" role="status">
                <Spinner />
                {t("pairWaiting")}
              </p>
            </>
          )}
          {(view.kind === "denied" || view.kind === "expired" || view.kind === "failed") && (
            <Ended view={view} onRetry={retry} />
          )}
        </div>
      </Card>
    </main>
  );
}
