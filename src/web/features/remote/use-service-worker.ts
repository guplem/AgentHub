import { useEffect } from "react";

// The worker lives under /api, behind the device check, and takes the whole app as its scope.
export const serviceWorkerUrl = "/api/remote/sw.js";

// Registers the service worker once the device may use the app. It needs a secure page: the
// computer's own address or the Tailscale address.
export function useServiceWorker(): void {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register(serviceWorkerUrl, { scope: "/" }).catch(() => undefined);
  }, []);
}

export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
