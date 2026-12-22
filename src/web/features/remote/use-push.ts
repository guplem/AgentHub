import { useEffect, useState } from "react";
import { PushInfo } from "../../../shared/remote.ts";
import { api } from "../../app/api.ts";
import { platformOf, pushSupport } from "./phone.ts";
import { isStandalone } from "./use-service-worker.ts";

// The worker may never start, such as in a private window: give up after a while.
export function workerReady(): Promise<ServiceWorkerRegistration> {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(new Error("The service worker did not start."));
      }, 10_000);
    }),
  ]);
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await workerReady();
  return registration.pushManager.getSubscription();
}

export interface Push {
  readonly support: ReturnType<typeof pushSupport>;
  // Null while nobody knows.
  readonly on: boolean | null;
  // Nobody could tell, such as where the worker of the browser does not start.
  readonly failed: boolean;
  readonly setOn: (on: boolean) => void;
}

// Whether this device can get notifications, and whether it does.
export function usePush(): Push {
  const support = pushSupport({
    platform: platformOf(navigator.userAgent, navigator.maxTouchPoints),
    standalone: isStandalone(),
    hasPushManager: "PushManager" in window && "serviceWorker" in navigator,
    secure: window.isSecureContext,
  });
  const [on, setOn] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (support !== "ready") return;
    currentSubscription()
      .then(async (subscription) => {
        if (subscription === null) return false;
        const endpoint = encodeURIComponent(subscription.endpoint);
        return (await api.get(`/api/remote/push?endpoint=${endpoint}`, PushInfo)).subscribed;
      })
      .then(setOn, () => {
        setFailed(true);
      });
  }, [support]);
  return { support, on, failed, setOn };
}
