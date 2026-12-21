import type { WebFeature } from "../../app/feature.ts";
import { AccessGate } from "./AccessGate.tsx";
import { DevicesPage } from "./Devices.tsx";
import { PairingPrompt } from "./PairingPrompt.tsx";
import "./remote.css";

export { DevicesList } from "./Devices.tsx";

// Use from the phone and other devices: the pairing screen of a new device, the prompt that
// allows it, and the list of paired devices.
export const feature: WebFeature = {
  id: "remote",
  path: "/devices",
  Page: DevicesPage,
  Gate: AccessGate,
  Overlay: PairingPrompt,
};
