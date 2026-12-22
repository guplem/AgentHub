import type { WebFeature } from "../../app/feature.ts";
import { text } from "../../app/i18n/index.ts";
import { AccessGate } from "./AccessGate.tsx";
import { connectMessages } from "./connect-messages.ts";
import { ConnectPage } from "./ConnectPage.tsx";
import { useRemoteHealth } from "./health.ts";
import { RemoteOverlay } from "./RemoteOverlay.tsx";
import "./remote.css";

// Pieces that the setup wizard and settings embed. The wizard does not exist yet, so `@public`
// keeps knip from calling them unused.
export { DevicesList } from "./Devices.tsx";
export { NotificationsSwitch } from "./NotificationsSwitch.tsx";
/** @public */
export { PhoneSteps, RemoteSetup } from "./RemoteSetup.tsx";
/** @public */
export { useRemoteStatus } from "./use-remote-status.ts";

// Use from the phone and other devices: "Open on another device" with its guided setup, the
// pairing screen of a new device, the prompt that allows it, and the paired devices.
export const feature: WebFeature = {
  id: "remote",
  path: "/connect",
  Page: ConnectPage,
  Gate: AccessGate,
  Overlay: RemoteOverlay,
  useHealth: useRemoteHealth,
  nav: { label: text(connectMessages, "nav"), icon: "smartphone", order: 50 },
};
