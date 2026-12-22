export type System = "windows" | "linux" | "mac" | "phone" | "other";

export interface Browser {
  readonly userAgent: string;
  readonly touchPoints: number;
}

// The device of the visitor, as far as the browser tells. "phone" is also a tablet: neither can run
// Agent Hub.
export function detectSystem({ userAgent, touchPoints }: Browser): System {
  if (/iPhone|iPad|iPod|Android/i.test(userAgent)) return "phone";
  if (/Windows/i.test(userAgent)) return "windows";
  // An iPad says that it is a Mac, but no Mac has a touch screen.
  if (/Macintosh/i.test(userAgent)) return touchPoints > 1 ? "phone" : "mac";
  if (/CrOS/i.test(userAgent)) return "other";
  return /Linux/i.test(userAgent) ? "linux" : "other";
}
