import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { restingPlace } from "./view.ts";

const nearPx = 80;
const roomAbovePx = 12;

export interface Rest {
  readonly scroller: RefObject<HTMLDivElement | null>;
  readonly content: RefObject<HTMLDivElement | null>;
  // The person reads higher up, so the newest message is out of sight.
  readonly away: boolean;
  readonly onScroll: () => void;
  readonly toEnd: () => void;
}

// Keeps a conversation where it rests while it grows: at its end, or with the card that waits in sight
// from its top. A person who reads higher up stays there. `card` is the id of the card, or null.
export function useRest(card: string | null, own: number): Rest {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const resting = useRef(true);
  const [away, setAway] = useState(false);

  const place = useCallback((): number => {
    const area = scroller.current;
    if (area === null) return 0;
    const waits = area.querySelector("[data-waits]");
    const top =
      waits === null
        ? null
        : area.scrollTop + waits.getBoundingClientRect().top - area.getBoundingClientRect().top - roomAbovePx;
    return restingPlace(area.scrollHeight - area.clientHeight, top);
  }, []);
  const settle = useCallback(() => {
    if (scroller.current !== null) scroller.current.scrollTop = place();
  }, [place]);

  useLayoutEffect(() => {
    settle();
    const inside = content.current;
    const outside = scroller.current;
    if (inside === null || outside === null) return;
    // New text, a picture that loads, a keyboard that opens: each changes a height.
    const watch = new ResizeObserver(() => {
      if (resting.current) settle();
    });
    watch.observe(inside);
    watch.observe(outside);
    return () => {
      watch.disconnect();
    };
  }, [settle]);
  // The person's own message always comes into view.
  useLayoutEffect(() => {
    if (own === 0) return;
    resting.current = true;
    settle();
  }, [own, settle]);
  // The person scrolled inside a tall card to answer it. The conversation goes on from there.
  const answered = useRef(false);
  useEffect(() => {
    if (card === null) return;
    return () => {
      const area = scroller.current;
      if (area === null || !answered.current) return;
      resting.current = true;
      settle();
    };
  }, [card, settle]);

  return {
    scroller,
    content,
    away,
    onScroll: () => {
      const area = scroller.current;
      if (area === null) return;
      const target = place();
      const below = area.scrollHeight - area.clientHeight - area.scrollTop;
      resting.current = Math.abs(area.scrollTop - target) < (card === null ? nearPx : roomAbovePx);
      answered.current = card !== null && area.scrollTop >= target - nearPx;
      setAway(below >= nearPx && area.scrollTop < target - nearPx);
    },
    toEnd: () => {
      resting.current = true;
      settle();
    },
  };
}
