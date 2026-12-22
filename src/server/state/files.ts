import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

// Windows refuses a rename for a moment while another process (an antivirus, a backup tool) reads the file.
export const busyCodes = new Set(["EPERM", "EACCES", "EBUSY"]);

export async function renameRetrying(from: string, to: string, attempts = 10): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? "";
      if (attempt >= attempts || !busyCodes.has(code)) throw error;
      await Bun.sleep(attempt * 20);
    }
  }
}

// Writes through a temporary file and a rename, so a reader never sees half a file.
export async function writeFileAtomic(
  file: string,
  content: string | Uint8Array,
  mode = 0o666,
): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  const temporary = `${file}.${String(process.pid)}.${crypto.randomUUID()}.tmp`;
  await writeFile(temporary, content, { flag: "wx", mode });
  try {
    await renameRetrying(temporary, file);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

export type TolerantJson = { ok: true; value: unknown } | { ok: false; reason: "missing" | "invalid" };

// A missing or broken file is a result. Any other read error, such as a file that Windows holds
// for a moment, throws: a caller must never mistake it for a missing file and write over the data.
export async function readJsonTolerant(file: string): Promise<TolerantJson> {
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { ok: false, reason: "missing" };
    throw error;
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}
