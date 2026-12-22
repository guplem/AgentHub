import { useEffect, useState } from "react";

// Without a sign of the person for this long, the page counts as left alone.
export const aloneAfterMs = 3 * 60_000;

const signs = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "focus"] as const;

// True while the page is on the screen and the person did something in it lately.
export function useSomebodyThere(): boolean {
  const [there, setThere] = useState(() => document.visibilityState === "visible");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const away = (): void => {
      clearTimeout(timer);
      setThere(false);
    };
    const here = (): void => {
      if (document.visibilityState !== "visible") {
        away();
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(away, aloneAfterMs);
      setThere(true);
    };
    here();
    document.addEventListener("visibilitychange", here);
    for (const sign of signs) window.addEventListener(sign, here, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", here);
      for (const sign of signs) window.removeEventListener(sign, here, { capture: true });
    };
  }, []);
  return there;
}
