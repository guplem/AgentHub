// The server answers only to its own addresses. This stops a web page on another site from
// reaching it through the browser (DNS rebinding and cross-site requests).
export function localHosts(port: number): string[] {
  return [`127.0.0.1:${String(port)}`, `localhost:${String(port)}`];
}

export function guardRequest(request: Request, allowedHosts: readonly string[]): string | null {
  const host = request.headers.get("host");
  if (host === null || !allowedHosts.includes(host)) return "Host not allowed";
  const origin = request.headers.get("origin");
  if (origin === null) return null;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return "Origin not allowed";
  }
  return allowedHosts.includes(originHost) ? null : "Origin not allowed";
}
