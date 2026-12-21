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
  if (days < 7) return new Intl.DateTimeFormat(language, { weekday: "long" }).format(at);
  const sameYear = at.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(language, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(at);
}

// A size that a person reads: "820 bytes", "14 KB", "2.3 MB".
export function sizeText(bytes: number, language: string): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: value < 10 ? 1 : 0 }).format(value);
  return `${number} ${units[unit] ?? "GB"}`;
}
