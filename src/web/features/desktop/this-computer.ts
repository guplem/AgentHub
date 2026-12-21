// True when the page runs on the computer where Agent Hub runs: its local address.
export function isThisComputer(hostname: string): boolean {
  return hostname === "127.0.0.1" || hostname === "localhost";
}
