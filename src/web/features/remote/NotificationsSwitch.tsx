import { useState, type ReactNode } from "react";
import { z } from "zod";
import { PushInfo } from "../../../shared/remote.ts";
import { api } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { Link } from "../../app/router.tsx";
import { Button, Toggle, useToast } from "../../app/ui/index.ts";
import { keyBytes } from "./phone.ts";
import { phoneMessages } from "./phone-messages.ts";
import { currentSubscription, usePush, workerReady } from "./use-push.ts";

function sameKey(had: ArrayBuffer | null, wanted: Uint8Array): boolean {
  if (had === null) return false;
  const bytes = new Uint8Array(had);
  return bytes.length === wanted.length && bytes.every((byte, index) => byte === wanted[index]);
}

// The switch for notifications on this device, with a plain word on the browser's question.
export function NotificationsSwitch({
  steps = null,
}: {
  // The page with the steps to install the app, where they are not beside the switch.
  readonly steps?: string | null;
}): ReactNode {
  const t = useT(phoneMessages);
  const toast = useToast();
  const { language } = usePreferences();
  const { support, on: known, failed: unknown, setOn } = usePush();
  const on = known === true;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<"blocked" | "failed" | null>(null);
  if (support === "needs-install")
    return (
      <div className="stack">
        <p>{t("pushNeedsInstall")}</p>
        {steps !== null && (
          <div>
            <Link to={steps} className="ui-button ui-button--primary ui-button--md">
              <span className="ui-button__text">{t("pushSteps")}</span>
            </Link>
          </div>
        )}
      </div>
    );
  if (support === "unsupported") return <p className="page__note">{t("pushUnsupported")}</p>;

  const turnOn = async (): Promise<void> => {
    if ((await Notification.requestPermission()) !== "granted") {
      setProblem("blocked");
      return;
    }
    const { publicKey } = await api.get("/api/remote/push", PushInfo);
    const registration = await workerReady();
    const key = keyBytes(publicKey);
    let subscription = await registration.pushManager.getSubscription();
    // A subscription made with an older key of this computer can never work: make a new one.
    if (subscription !== null && !sameKey(subscription.options.applicationServerKey, key)) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    });
    await api.put("/api/remote/push", { ...subscription.toJSON(), language }, z.undefined());
    setOn(true);
  };
  const turnOff = async (): Promise<void> => {
    const subscription = await currentSubscription();
    if (subscription !== null) {
      await api.post("/api/remote/push/remove", { endpoint: subscription.endpoint }, z.undefined());
      await subscription.unsubscribe();
    }
    setOn(false);
  };
  const change = (wanted: boolean): void => {
    setBusy(true);
    setProblem(null);
    (wanted ? turnOn() : turnOff())
      .catch(() => {
        setProblem("failed");
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const test = async (): Promise<void> => {
    try {
      const subscription = await currentSubscription();
      if (subscription === null) return;
      await api.post(
        "/api/remote/push/test",
        { endpoint: subscription.endpoint, title: t("pushTestTitle"), body: t("pushTestBody"), url: "/" },
        z.undefined(),
      );
      toast.show("info", t("pushTestSent"));
    } catch {
      toast.show("error", t("pushTestFailed"));
    }
  };
  return (
    <div className="stack">
      <Toggle
        checked={on}
        disabled={busy}
        onChange={change}
        label={t("pushSwitch")}
        description={t("pushText")}
      />
      {unknown && known === null && <p role="alert">{t("pushUnknown")}</p>}
      {problem !== null && <p role="alert">{problem === "blocked" ? t("pushBlocked") : t("pushFailed")}</p>}
      {on && (
        <div className="actions remote-actions">
          <Button size="sm" icon="message" onClick={test}>
            {t("pushTest")}
          </Button>
        </div>
      )}
    </div>
  );
}
