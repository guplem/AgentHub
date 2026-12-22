import { useEffect } from "react";
import { z } from "zod";
import { inViewMs } from "../../../shared/remote.ts";
import { api } from "../../app/api.ts";
import { useRouter } from "../../app/router.tsx";

async function endpointHere(): Promise<string | null> {
  if (!("serviceWorker" in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription())?.endpoint ?? null;
}

// Tells Agent Hub which page this device has on its screen, so it gets no notification about what it
// shows. Only for a device with notifications.
export function useInView(): void {
  const { pathname } = useRouter();
  useEffect(() => {
    let last: string | null = null;
    let current = true;
    const tell = async (): Promise<void> => {
      const page = document.visibilityState === "visible" ? pathname : null;
      if (page === null && last === null) return;
      const endpoint = await endpointHere();
      if (endpoint === null || !current) return;
      last = page;
      await api.post("/api/remote/push/in-view", { endpoint, page }, z.undefined());
    };
    const say = (): void => {
      tell().catch(() => undefined);
    };
    say();
    const timer = setInterval(say, inViewMs / 2);
    document.addEventListener("visibilitychange", say);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", say);
    };
  }, [pathname]);
}
