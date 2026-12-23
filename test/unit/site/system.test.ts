import { expect, test } from "bun:test";
import { detectSystem } from "../../../site/client/system.ts";

const cases = {
  windows: [
    { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0", touchPoints: 0 },
    // A Windows laptop with a touch screen is still a computer.
    { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/140.0", touchPoints: 10 },
  ],
  linux: [{ userAgent: "Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101 Firefox/140.0", touchPoints: 0 }],
  mac: [
    // A Mac with an Apple chip says "Intel" too.
    { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1", touchPoints: 0 },
    { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Firefox/140.0", touchPoints: 0 },
  ],
  phone: [
    { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148", touchPoints: 5 },
    { userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140.0 Mobile", touchPoints: 5 },
    // An iPad says that it is a Mac, but no Mac has a touch screen.
    { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1", touchPoints: 5 },
  ],
  other: [
    { userAgent: "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/140.0", touchPoints: 0 },
    { userAgent: "", touchPoints: 0 },
  ],
} as const;

for (const [system, browsers] of Object.entries(cases))
  for (const browser of browsers)
    test(`${browser.userAgent || "no name"} with ${browser.touchPoints} touch points is ${system}`, () => {
      expect(detectSystem(browser)).toBe(system as ReturnType<typeof detectSystem>);
    });
