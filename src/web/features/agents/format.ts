import { withCapital } from "../../app/names.ts";

// Words for times, in the person's language: "Today, 8:10", "Yesterday", "Monday", "3 Dec".
export function activityText(
  iso: string,
  now: Date,
  language: string,
  words: { readonly today: string; readonly yesterday: string },
): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const day = (date: Date): number => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  if (days <= 0) {
    const time = new Intl.DateTimeFormat(language, { hour: "numeric", minute: "2-digit" }).format(at);
    return `${words.today}, ${time}`;
  }
  if (days === 1) return words.yesterday;
  if (days < 7) return withCapital(new Intl.DateTimeFormat(language, { weekday: "long" }).format(at));
  const sameYear = at.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(language, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(at);
}
