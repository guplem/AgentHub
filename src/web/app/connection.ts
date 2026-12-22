// The page runs on this computer, not on another device through Tailscale.
export function isLocalPage(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

// What to check when Agent Hub did not answer. On the computer itself, the computer is on.
export const noAnswerKey = (hostname: string): "noAnswerHere" | "noAnswerAway" =>
  isLocalPage(hostname) ? "noAnswerHere" : "noAnswerAway";

// What the top bar says about the connection. On the computer itself all is quiet, until Agent Hub
// has not answered for a while or has gone away (`tried`).
export function connectionWords(now: {
  readonly local: boolean;
  readonly connected: boolean;
  readonly tried: boolean;
}): "connected" | "connecting" | "reconnecting" | "reconnectingHere" | null {
  if (now.local) return now.connected || !now.tried ? null : "reconnectingHere";
  if (now.connected) return "connected";
  return now.tried ? "reconnecting" : "connecting";
}

// Which text says how to open a stopped Agent Hub, for the computer that shows the page.
export function openAgainText(userAgent: string): "openFromStartMenu" | "openFromSpotlight" | "openFromApps" {
  if (userAgent.includes("Macintosh")) return "openFromSpotlight";
  return userAgent.includes("Windows") ? "openFromStartMenu" : "openFromApps";
}
