import { useEffect, useRef } from "react";
import { inViewMs, type InViewBody } from "../../../shared/remote.ts";
import { useRouter } from "../../app/router.tsx";
import { useSomebodyThere } from "../../app/somebody-there.ts";

const tab = crypto.randomUUID();
// Kept, because a phone that locks leaves no time to ask for it.
let known: string | null = null;

async function endpointHere(): Promise<string | null> {
  if (!("serviceWorker" in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  known = (await registration?.pushManager.getSubscription())?.endpoint ?? null;
  return known;
}

// `keepalive` lets the request out also while the page closes.
function send(endpoint: string, page: string | null): void {
  const body: InViewBody = { endpoint, tab, page };
  fetch("/api/remote/push/in-view", {
    method: "POST",
    keepalive: true,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => undefined);
}

// Tells Agent Hub which page this device has on its screen while the person is there, so it gets no
// notification about what they see. Only for a device with notifications.
export function useInView(): void {
  const { pathname } = useRouter();
  const there = useSomebodyThere();
  const told = useRef(false);
  useEffect(() => {
    let current = true;
    const gone = (): void => {
      if (told.current && known !== null) send(known, null);
      told.current = false;
    };
    const say = (): void => {
      if (!there || document.visibilityState !== "visible") {
        gone();
        return;
      }
      endpointHere().then(
        (endpoint) => {
          if (endpoint === null || !current) return;
          told.current = true;
          send(endpoint, pathname);
        },
        () => undefined,
      );
    };
    const onVisibility = (): void => {
      if (document.visibilityState === "visible") say();
      else gone();
    };
    say();
    const timer = setInterval(say, inViewMs / 2);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", gone);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", gone);
    };
  }, [pathname, there]);
}
