// The names that the page shows for things that have a technical name on the disk.

// "create-exercise" reads as "Create exercise".
export function skillLabel(name: string): string {
  const words = name.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
