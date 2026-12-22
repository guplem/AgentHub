import { useLayoutEffect, type RefObject } from "react";

const place = "--toasts-bottom";

// Keeps the short messages above the box to write, however tall a long text or its files make it.
export function useToastsAbove(box: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    const root = document.documentElement;
    const set = (): void => {
      // A box that is not on the screen, such as in the list of a phone, has no height.
      if (element.offsetHeight === 0) root.style.removeProperty(place);
      else
        root.style.setProperty(
          place,
          `${String(Math.max(0, innerHeight - element.getBoundingClientRect().top))}px`,
        );
    };
    const watch = new ResizeObserver(set);
    watch.observe(element);
    addEventListener("resize", set);
    return () => {
      watch.disconnect();
      removeEventListener("resize", set);
      root.style.removeProperty(place);
    };
  }, [box]);
}
