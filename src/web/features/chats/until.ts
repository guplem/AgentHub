import type { Language } from "../../app/i18n/define.ts";
import type { messages } from "./messages.ts";

type Key = Extract<keyof (typeof messages)["en"], `until${string}`>;

const minuteMs = 60_000;

function daysBetween(from: Date, to: Date): number {
  const start = (time: Date): number => Date.UTC(time.getFullYear(), time.getMonth(), time.getDate());
  return Math.round((start(to) - start(from)) / (24 * 60 * minuteMs));
}

// When an AI works again after its limit, in the person's words and on their clock.
export function untilText(
  until: string,
  now: Date,
  t: (key: Key, values?: Record<string, string>) => string,
  language: Language,
): string {
  const when = new Date(until);
  if (when <= now) return t("untilNow");
  if (when.getTime() - now.getTime() < 2 * minuteMs) return t("untilSoon");
  const time = new Intl.DateTimeFormat(language, { hour: "numeric", minute: "2-digit" }).format(when);
  // "A las 9:00", but "a la 1:00".
  const at = t(when.getHours() === 1 ? "untilAtOne" : "untilAt", { time });
  const days = daysBetween(now, when);
  if (days === 0) return t("untilToday", { at });
  if (days === 1) return t("untilTomorrow", { at });
  const say = (options: Intl.DateTimeFormatOptions): string =>
    new Intl.DateTimeFormat(language, options).format(when);
  if (days < 7) return t("untilWeekday", { day: say({ weekday: "long" }), at });
  // Catalan says "l'1 de gener" and "l'11 de gener", but "el 4 de gener".
  const vowel = when.getDate() === 1 || when.getDate() === 11;
  return t(vowel ? "untilDateVowel" : "untilDate", { day: say({ day: "numeric", month: "long" }), at });
}
