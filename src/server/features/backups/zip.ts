// One folder as one zip file, and back. Files go through as streams, so a very large one does not
// fill the memory.
import { createReadStream, createWriteStream, type WriteStream } from "node:fs";
import { mkdir, open, rm, stat, utimes } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { crc32 } from "node:zlib";
import { fromFd, type Entry, type ZipFile as OpenZip } from "yauzl";
import { ZipFile } from "yazl";
import { insidePath } from "../agents/index.ts";
import { Stopped } from "./problems.ts";
import { fullPath, scanFolder } from "./scan.ts";

// Files that are compressed already. Squeezing them again only takes time.
const packed =
  /\.(jpe?g|png|gif|webp|heic|mp[34]|m4[av]|mov|avi|mkv|webm|ogg|zip|7z|rar|gz|docx|xlsx|pptx|pdf)$/i;

// A zip refuses names that Windows would read as another place. Linux allows them in a folder.
const zipName = (path: string): string => path.replaceAll("\\", "_").replace(/^([a-zA-Z]):/, "$1_");

// Ends the writing, and waits until the system let the file go. Before that, the file may only be
// about to come, and would come back after it was removed.
function closed(stream: WriteStream): Promise<void> {
  return new Promise((resolve) => {
    if (stream.closed) resolve();
    else stream.once("close", resolve).destroy();
  });
}

// Writes everything in `folder` to the zip file `file`.
export async function zipFolder(folder: string, file: string, signal?: AbortSignal): Promise<void> {
  const { files, folders } = await scanFolder(folder);
  const zip = new ZipFile();
  const failed = Promise.withResolvers<never>();
  failed.promise.catch(() => undefined);
  zip.on("error", (error) => failed.reject(error));
  // Folders first, so an empty one comes back too.
  for (const path of [...folders].sort()) {
    zip.addEmptyDirectory(zipName(path), { mtime: (await stat(fullPath(folder, path))).mtime });
  }
  for (const [path, found] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    zip.addReadStreamLazy(
      zipName(path),
      {
        mtime: new Date(found.mtimeMs),
        mode: 0o100000 | (found.mode & 0o777),
        compress: !packed.test(path),
      },
      (give) => {
        if (signal?.aborted === true) {
          failed.reject(new Stopped());
          return;
        }
        const stream = createReadStream(fullPath(folder, path));
        stream.on("error", (error) => failed.reject(error));
        give(null, stream);
      },
    );
  }
  zip.end();
  const written = createWriteStream(fullPath(file));
  try {
    await Promise.race([pipeline(zip.outputStream, written), failed.promise]);
  } catch (error) {
    await closed(written);
    await rm(fullPath(file), { force: true }).catch(() => undefined);
    throw error;
  }
  const done = await open(fullPath(file), "r+");
  await done.sync().catch(() => undefined);
  await done.close();
}

function openZip(fd: number): Promise<OpenZip> {
  return new Promise((resolve, reject) => {
    fromFd(fd, { lazyEntries: true, autoClose: false }, (error, zip) => {
      if (error === null) resolve(zip);
      else reject(error);
    });
  });
}

function streamOf(zip: OpenZip, entry: Entry): Promise<Readable> {
  return new Promise((resolve, reject) => {
    zip.openReadStream(entry, (error, stream) => {
      if (error === null) resolve(stream);
      else reject(error);
    });
  });
}

async function nextEntry(zip: OpenZip): Promise<Entry | null> {
  return new Promise((resolve, reject) => {
    const clear = (): void => {
      zip.removeListener("entry", onEntry);
      zip.removeListener("end", onEnd);
      zip.removeListener("error", onError);
    };
    const onEntry = (entry: Entry): void => {
      clear();
      resolve(entry);
    };
    const onEnd = (): void => {
      clear();
      resolve(null);
    };
    const onError = (error: Error): void => {
      clear();
      reject(error);
    };
    zip.on("entry", onEntry);
    zip.on("end", onEnd);
    zip.on("error", onError);
    zip.readEntry();
  });
}

// Writes the files of the zip `file` into `folder`. An entry that would land outside is refused.
export async function unzipTo(
  file: string,
  folder: string,
  onProgress: (done: number, total: number) => void = () => undefined,
  signal?: AbortSignal,
): Promise<void> {
  await mkdir(fullPath(folder), { recursive: true });
  const handle = await open(fullPath(file), "r");
  try {
    const zip = await openZip(handle.fd);
    let done = 0;
    for (let entry = await nextEntry(zip); entry !== null; entry = await nextEntry(zip)) {
      if (signal?.aborted === true) throw new Stopped();
      done += 1;
      onProgress(done, zip.entryCount);
      const isFolder = entry.fileName.endsWith("/");
      const path = isFolder ? entry.fileName.slice(0, -1) : entry.fileName;
      const full = insidePath(folder, path);
      if (full === null) throw new Error(`The backup holds a file with a name that is not allowed: ${path}`);
      const target = fullPath(full);
      if (isFolder) {
        await mkdir(target, { recursive: true });
        continue;
      }
      await mkdir(fullPath(dirname(join(folder, path))), { recursive: true });
      const mode = (entry.externalFileAttributes >>> 16) & 0o777;
      // The zip keeps a checksum of each file, and the reader does not compare it.
      let sum = 0;
      await pipeline(
        await streamOf(zip, entry),
        async function* (chunks: AsyncIterable<Buffer>) {
          for await (const chunk of chunks) {
            sum = crc32(chunk, sum);
            yield chunk;
          }
        },
        createWriteStream(target, { mode: mode === 0 ? 0o644 : mode | 0o600 }),
      );
      if (sum !== entry.crc32) throw new Error(`The backup holds a damaged file: ${path}`);
      const when = entry.getLastModDate();
      await utimes(target, when, when);
    }
  } finally {
    await handle.close();
  }
}
