// Reads a usage limit from the words of an AI program, for the programs that tell it in no other way.
import type { EngineLimit } from "../../shared/engine-events.ts";

const dayMs = 24 * 60 * 60_000;
// A time further away than this is a mistake in the reading.
const mostAheadMs = 62 * dayMs;

const unitMs = (unit: string): number =>
  ({ d: dayMs, h: 60 * 60_000, m: 60_000, s: 1_000 })[unit.charAt(0).toLowerCase()] ?? 0;

const amount = /(\d+(?:\.\d+)?)\s*(days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)(?![a-z])/gi;

// "in ~43 min", "in 3 days 4 hours", "after 4h22m10s".
function fromNow(words: string, now: Date): number | null {
  const part = /\b(?:in|after|within)\s+(?:about\s+|~\s*)?(\d[^.;)(]*(?:\.\d[^.;)(]*)?)/i.exec(words)?.[1];
  if (part === undefined) return null;
  let total = 0;
  let end = 0;
  for (const match of part.matchAll(amount)) {
    // Only the amounts that follow each other: "in 2 hours, after 5 tries" is two hours.
    if (!/^[\s,]*(?:and\s+)?$/i.test(part.slice(end, match.index))) break;
    total += Number(match[1]) * unitMs(match[2] ?? "");
    end = match.index + match[0].length;
  }
  return total === 0 ? null : now.getTime() + total;
}

// "at 12:40 AM", or "at Dec 25th, 2026 3:05 PM", on this computer's clock.
function atClock(words: string, now: Date): number | null {
  const found =
    /\bat\s+(?:([A-Z][a-z]{2})[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4}),?\s+)?(\d{1,2}):(\d\d)\s*(am|pm)\b/i.exec(
      words,
    );
  if (found === null) return null;
  const [, month, day, year, hour = "", minute = "", half = ""] = found;
  const time = new Date(month === undefined ? now : `${month} ${day ?? ""}, ${year ?? ""}`);
  time.setHours((Number(hour) % 12) + (half.toLowerCase() === "pm" ? 12 : 0), Number(minute), 0, 0);
  // A time with no day is the next one.
  if (month === undefined && time <= now) time.setDate(time.getDate() + 1);
  return time.getTime();
}

function whenIn(words: string, now: Date): number | null {
  const written = /\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)?/.exec(words)?.[0];
  if (written !== undefined) return new Date(written).getTime();
  return fromNow(words, now) ?? atClock(words, now);
}

// The time as the port tells it, or nothing for one that makes no sense.
export function untilOf(time: number | null, now: Date): { until?: string } {
  if (time === null || !(time > now.getTime()) || time > now.getTime() + mostAheadMs) return {};
  return { until: new Date(time).toISOString() };
}

// The same from a time in seconds, as the programs send it.
export const untilSeconds = (value: unknown, now: Date): { until?: string } =>
  untilOf(typeof value === "number" ? value * 1_000 : null, now);

const credit =
  /credit balance|insufficient[_ -](?:quota|credits?|balance|funds)|(?:out of|no|not enough|more) credits?\b(?! to unlock)|payment required|\b402\b|billing_error|spend(?:ing)?[_ ]limit/i;
const use =
  /usage[_ ]limit|rate[_ -]?limit|\b429\b|too many requests|resource_exhausted|\bquota\b|limit (?:was |has been )?(?:reached|exceeded)|(?:reached|hit) your [\w ]*limit/i;

// The limit that these words tell, or null when they tell of something else.
export function limitOf(words: string, now: Date = new Date()): EngineLimit | null {
  if (credit.test(words)) return { kind: "credit" };
  return use.test(words) ? { kind: "wait", ...untilOf(whenIn(words, now), now) } : null;
}
