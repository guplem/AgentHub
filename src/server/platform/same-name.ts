// When two names mean one file. Windows and a Mac see no difference between capitals, and a Mac also
// sees none between the two ways to write an accent in Unicode (one character, or a letter with a mark).
export function nameKey(path: string, platform: NodeJS.Platform = process.platform): string {
  if (platform === "win32") return path.toLowerCase();
  if (platform === "darwin") return path.normalize("NFC").toLowerCase();
  return path;
}
