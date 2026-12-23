// The names that the page shows for things that have a technical name on the disk.

export const withCapital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

// "create-exercise" reads as "Create exercise".
export function skillLabel(name: string): string {
  const words = name.replace(/[-_]+/g, " ").trim();
  return withCapital(words);
}
