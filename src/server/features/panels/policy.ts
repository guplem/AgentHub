// The rules for the browser in each answer to a panel. Adapted from Eva's `widget-policy.ts`.
import { panelPrefix, panelSandbox } from "../../../shared/panels.ts";

// `host` is the address that the browser used, which the guard checked. The panel may run its own
// code and read under its own token. It reaches no other address: it can read the person's files, so
// it must have no way to send them out. The sandbox holds also when the address opens in its own tab.
export function panelPolicy(host: string, token: string): string {
  const base = ["http", "https"].map((scheme) => `${scheme}://${host}${panelPrefix}${token}/`).join(" ");
  return [
    `sandbox ${panelSandbox}`,
    "default-src 'none'",
    `script-src 'unsafe-inline' ${base}`,
    `style-src 'unsafe-inline' ${base}`,
    `font-src data: ${base}`,
    `img-src data: blob: ${base}`,
    `media-src data: blob: ${base}`,
    `connect-src ${base}`,
    "frame-src 'none'",
    "child-src 'none'",
    "worker-src 'none'",
    "manifest-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    `frame-ancestors http://${host} https://${host}`,
    // Not every browser knows this one yet.
    "webrtc 'block'",
  ].join("; ");
}
