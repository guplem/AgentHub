import { startAsk } from "./ask.ts";
import { startCopy, startSend } from "./copy.ts";
import { startParts, startReveals } from "./reveal.ts";
import { detectSystem } from "./system.ts";
import { makeTabs } from "./tabs.ts";
import { startVideo } from "./video.ts";

// Everything here only adds to a page that is already whole. Each part stands alone: when one
// fails in an old browser, the others still start.
const parts = [
  (): void => {
    const system = detectSystem({ userAgent: navigator.userAgent, touchPoints: navigator.maxTouchPoints });
    const onPhone = system === "phone";
    for (const part of document.querySelectorAll<HTMLElement>("[data-only-phone]")) part.hidden = !onPhone;
    for (const part of document.querySelectorAll<HTMLElement>("[data-only-computer]")) part.hidden = onPhone;
    makeTabs(
      document.querySelector("[data-systems]"),
      system === "linux" || system === "mac" ? system : "windows",
    );
  },
  (): void => {
    makeTabs(document.querySelector(".folders__tabs"), "example-teacher");
  },
  startCopy,
  startSend,
  startAsk,
  startReveals,
  startParts,
  startVideo,
];
for (const start of parts) {
  try {
    start();
  } catch {
    // The page works without this part.
  }
}
