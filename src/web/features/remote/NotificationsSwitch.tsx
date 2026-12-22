import { useEffect, useState, type ReactNode } from "react";
import { z } from "zod";
import { PushInfo } from "../../../shared/remote.ts";
import { api } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { Button, Toggle, useToast } from "../../app/ui/index.ts";
import { keyBytes, platformOf, pushSupport } from "./phone.ts";
import { phoneMessages } from "./phone-messages.ts";
import { isStandalone } from "./use-service-worker.ts";

// The worker may never start, such as in a private window: give up after a while.
function workerReady(): Promise<ServiceWorkerRegistration> {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(new Error("The service worker did not start."));
      }, 10_000);
    }),
  ]);
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await workerReady();
  return registration.pushManager.getSubscription();
}

function sameKey(had: ArrayBuffer | null, wanted: Uint8Array): boolean {
  if (had === null) return false;
  const bytes = new Uint8Array(had);
  return bytes.length === wanted.length && bytes.every((byte, index) => byte === wanted[index]);
}

// The switch for notifications on this device, with a plain word on the browser's question.
export function NotificationsSwitch(): ReactNode {
  const t = useT(phoneMessages);
  const toast = useToast();
  const { language } = usePreferences();
  const support = pushSupport({
    platform: platformOf(navigator.userAgent, navigator.maxTouchPoints),
    standalone: isStandalone(),
    hasPushManager: "PushManager" in window && "serviceWorker" in navigator,
    secure: window.isSecureContext,
  });
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<"blocked" | "failed" | null>(null);
  useEffect(() => {
    if (support !== "ready") return;
    void currentSubscription().then(async (subscription) => {
      if (subscription === null) return;
      const info = await api.get(
        `/api/remote/push?endpoint=${encodeURIComponent(subscription.endpoint)}`,
        PushInfo,
      );
      setOn(info.subscribed);
    });
  }, [support]);
  if (support === "needs-install") return <p>{t("pushNeedsInstall")}</p>;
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
  const test = (): void => {
    void currentSubscription().then(async (subscription) => {
      if (subscription === null) return;
      await api.post(
        "/api/remote/push/test",
        { endpoint: subscription.endpoint, title: t("pushTestTitle"), body: t("pushTestBody"), url: "/" },
        z.undefined(),
      );
      toast.show("info", t("pushTestSent"));
    });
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
