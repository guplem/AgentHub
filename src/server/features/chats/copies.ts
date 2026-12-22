// Keeps the files that a backup takes, one for each chat, apart from the chats themselves: those
// change every two seconds while an agent works, and each time the person reads them.
import { mkdir, readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { Chat } from "../../../shared/chats.ts";
import { writeFileAtomic } from "../../state/files.ts";
import { forBackup } from "./archive.ts";

export interface CopySource {
  readonly id: string;
  readonly path: string;
  readonly working: boolean;
}

export class CopyFiles {
  // The time of the chat's file at its last copy.
  readonly #done = new Map<string, number>();

  constructor(private readonly folder: string) {}

  async of(chats: readonly CopySource[]): Promise<Map<string, string>> {
    await mkdir(this.folder, { recursive: true });
    const files = new Map<string, string>();
    for (const chat of chats) {
      const target = this.#file(chat.id);
      // One that cannot be read now keeps what the backup has.
      if (await this.#refresh(chat, target).catch(() => false)) files.set(chat.id, target);
    }
    return files;
  }

  async remove(id: string): Promise<void> {
    this.#done.delete(id);
    await rm(this.#file(id), { force: true }).catch(() => undefined);
  }

  #file(id: string): string {
    return join(this.folder, `${id}.json`);
  }

  // True when `target` holds the chat.
  async #refresh({ id, path, working }: CopySource, target: string): Promise<boolean> {
    const before = await readFile(target, "utf8").catch(() => null);
    // A turn that runs is copied once it ends.
    if (before !== null && working) return true;
    const { mtimeMs } = await stat(path);
    if (before !== null && this.#done.get(id) === mtimeMs) return true;
    const chat = Chat.parse(JSON.parse(await readFile(path, "utf8")));
    const text = `${JSON.stringify(forBackup(chat), null, 2)}\n`;
    if (text !== before) await writeFileAtomic(target, text);
    this.#done.set(id, mtimeMs);
    return true;
  }
}
