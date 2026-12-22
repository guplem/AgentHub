import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { restingPlace } from "./view.ts";

const nearPx = 80;
const roomAbovePx = 12;

export interface Rest {
  readonly scroller: RefObject<HTMLDivElement | null>;
  readonly content: RefObject<HTMLDivElement | null>;
  // There is more below what shows.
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
  const look = useCallback(() => {
    const area = scroller.current;
    if (area !== null) setAway(area.scrollHeight - area.clientHeight - area.scrollTop >= nearPx);
  }, []);
  const settle = useCallback(() => {
    if (scroller.current !== null) scroller.current.scrollTop = place();
    look();
  }, [place, look]);
  const toEnd = useCallback(() => {
    const area = scroller.current;
    if (area === null) return;
    area.scrollTop = area.scrollHeight;
    // Below a tall card, the person left the place where the card rests.
    resting.current = Math.abs(area.scrollTop - place()) < nearPx;
    look();
  }, [place, look]);

  useLayoutEffect(() => {
    settle();
    const inside = content.current;
    const outside = scroller.current;
    if (inside === null || outside === null) return;
    // New text, a picture that loads, a keyboard that opens: each changes a height.
    const watch = new ResizeObserver(() => {
      // The keyboard opened for a field of the card: the field stays in sight.
      const field = outside.querySelector("[data-waits]")?.contains(document.activeElement);
      if (field === true) document.activeElement?.scrollIntoView({ block: "nearest" });
      else if (resting.current) settle();
      else look();
    });
    watch.observe(inside);
    watch.observe(outside);
    return () => {
      watch.disconnect();
    };
  }, [settle, look]);
  // The person's own message always comes into view, also below a card that waits.
  useLayoutEffect(() => {
    if (own > 0) toEnd();
  }, [own, toEnd]);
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
      resting.current = Math.abs(area.scrollTop - target) < (card === null ? nearPx : roomAbovePx);
      answered.current = card !== null && area.scrollTop >= target - nearPx;
      look();
    },
    toEnd,
  };
}
