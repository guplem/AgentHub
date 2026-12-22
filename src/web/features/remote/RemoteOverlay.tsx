import type { ReactNode } from "react";
import { useInView } from "./use-in-view.ts";
import { PairingPrompt } from "./PairingPrompt.tsx";
import { useServiceWorker } from "./use-service-worker.ts";

// On every page that may use the app: the prompt that allows a new device, and the service worker.
export function RemoteOverlay(): ReactNode {
  useServiceWorker();
  useInView();
  return <PairingPrompt />;
}
