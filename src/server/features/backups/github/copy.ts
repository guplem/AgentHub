// Brings the copy of an agent on GitHub in step with its folder, as commits.
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import type { Agent } from "../../../../shared/agents.ts";
import type { SkippedFile } from "../../../../shared/backups.ts";
import { pickFolder, type CopyRecord } from "../place.ts";
import { AgentFailure, codeOf, Stopped } from "../problems.ts";
import { fullPath, isGone, type Scan, type ScannedFile } from "../scan.ts";
import { folderNameFor } from "../../agents/index.ts";
import { Behind, type TreeChange } from "./api.ts";
import { largestFile } from "./config.ts";
import { blobName, recordPath, recordText, type Known, type Remote } from "./remote.ts";

// Files that hold passwords. They stay on this computer and in the backup folders.
const secretNames =
  /^(\.env(\..+)?|id_(rsa|dsa|ecdsa|ed25519)|.+\.(pem|key|pfx|p12)|\.npmrc|\.netrc|\.pgpass)$/i;
const exampleNames = /^\.env\.(example|sample|template)$/i;

export function isSecret(path: string): boolean {
  const name = path.split("/").at(-1) ?? "";
  return secretNames.test(name) && !exampleNames.test(name);
}

export interface CopyOptions {
  readonly signal: AbortSignal;
  readonly now: Date;
  readonly onProgress: (done: number, total: number) => void;
  // The words of a commit.
  readonly message: (agent: string, files: number) => string;
  // The git names of files that did not change since, by path, size and time.
  readonly names: Map<string, string>;
}

// One commit holds at most this much, so a long first copy keeps what it did when it breaks off.
const mostText = 2 * 1024 * 1024;
const mostBytes = 40 * 1024 * 1024;
const largestText = 256 * 1024;

async function nameOf(
  agent: Agent,
  path: string,
  file: ScannedFile,
  names: Map<string, string>,
): Promise<string> {
  const key = `${agent.id}\0${path}\0${String(file.size)}\0${String(file.mtimeMs)}`;
  const known = names.get(key);
  if (known !== undefined) return known;
  const hash = new Bun.CryptoHasher("sha1").update(`blob ${String(file.size)}\0`);
  for await (const chunk of createReadStream(fullPath(agent.folder, path))) hash.update(chunk as Uint8Array);
  const name = hash.digest("hex");
  names.set(key, name);
  return name;
}

// The bytes as text, or null when they are not plain text.
function asText(bytes: Uint8Array): string | null {
  if (bytes.length > largestText || bytes.includes(0)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

interface Plan {
  readonly folder: string;
  readonly changed: readonly { readonly path: string; readonly mode: string; readonly name: string }[];
  readonly removed: readonly string[];
  readonly skipped: SkippedFile[];
}

async function planOf(
  remote: Remote,
  known: Known,
  agent: Agent,
  scan: Scan,
  options: CopyOptions,
): Promise<Plan> {
  const copies = await remote.copies(known);
  let folder = pickFolder(agent, copies);
  const old = copies.find((copy) => copy.folder === folder);
  const oldName = old?.record?.name;
  if (oldName !== undefined && folderNameFor(oldName) !== folderNameFor(agent.name)) {
    folder = pickFolder({ id: "", name: agent.name }, copies);
  }
  const skipped: SkippedFile[] = scan.unread.map((path) => ({ path, reason: "busy" }));
  const changed: { path: string; mode: string; name: string }[] = [];
  const keep = new Set<string>();
  for (const [path, file] of [...scan.files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (options.signal.aborted) throw new Stopped();
    // A name that git itself uses cannot go into a repository.
    if (isSecret(path)) skipped.push({ path, reason: "secret" });
    else if (file.size > largestFile) skipped.push({ path, reason: "too-big" });
    else {
      const before = known.files.get(`${folder}/${path}`);
      const mode =
        process.platform === "win32" ? (before?.mode ?? "100644") : file.mode & 0o111 ? "100755" : "100644";
      try {
        const name = await nameOf(agent, path, file, options.names);
        if (before?.sha !== name || before.mode !== mode) changed.push({ path, mode, name });
        keep.add(path);
      } catch (error) {
        if (codeOf(error) !== "ENOENT") skipped.push({ path, reason: "busy" });
      }
    }
  }
  const removed: string[] = [];
  const holds = [...scan.unread, ...scan.away];
  const own = old === undefined ? [] : [`${old.folder}/`];
  for (const at of known.files.keys()) {
    const root = own.find((start) => at.startsWith(start));
    if (root === undefined) continue;
    const path = at.slice(root.length);
    const stays = keep.has(path) && root === `${folder}/`;
    const waits = holds.some((other) => path === other || path.startsWith(`${other}/`));
    // A file that stays out now, such as one that became a secret, goes from GitHub too.
    const left = skipped.find((file) => file.path === path);
    if (stays || waits || left?.reason === "busy") continue;
    if (keep.has(path) || left !== undefined || (await isGone(agent.folder, path))) removed.push(at);
  }
  if (old !== undefined && old.folder !== folder) removed.push(recordPath(old.folder));
  return { folder, changed, removed, skipped };
}

// Copies one agent. Gives the files that were left out.
async function copyOnce(
  remote: Remote,
  agent: Agent,
  scan: Scan,
  options: CopyOptions,
): Promise<readonly SkippedFile[]> {
  let known = await remote.now();
  const plan = await planOf(remote, known, agent, scan, options);
  const { folder, skipped } = plan;
  const before = await remote.record(known, folder);
  const about = {
    id: agent.id,
    name: agent.name,
    color: agent.color,
    icon: agent.icon,
    engine: agent.engine,
  };
  const total = plan.changed.length;
  const lastChange = before?.copiedAt ?? null;
  const touched = total + plan.removed.length > 0 || lastChange === null;
  const record: CopyRecord = {
    ...about,
    copiedAt: touched ? options.now.toISOString() : lastChange,
    historyAt: null,
  };
  const text = recordText(record);
  const sameRecord = known.files.get(recordPath(folder))?.sha === blobName(text);
  if (!touched && sameRecord) return skipped;

  const have = new Set([...known.files.values()].map((file) => file.sha));
  const message = options.message(
    agent.name,
    total + plan.removed.filter((path) => !path.startsWith(".")).length,
  );
  // The record goes first, so a first copy that breaks off keeps its folder.
  const first = {
    path: recordPath(folder),
    mode: "100644",
    content: recordText({ ...record, copiedAt: null }),
  };
  let batch: TreeChange[] = before === null ? [first] : [];
  let texts = 0;
  let bytes = 0;
  let done = 0;
  options.onProgress(0, total);
  for (const { path, mode, name } of plan.changed) {
    if (options.signal.aborted) throw new Stopped();
    const at = `${folder}/${path}`;
    if (have.has(name)) batch.push({ path: at, mode, sha: name });
    else {
      const content = await readFile(fullPath(agent.folder, path)).catch(() => null);
      const steady = content !== null && blobName(content) === name;
      // It changed since the scan. The next pass takes it.
      if (!steady) skipped.push({ path, reason: "busy" });
      else {
        const plain = asText(content);
        if (plain !== null) {
          batch.push({ path: at, mode, content: plain });
          texts += content.length;
        } else {
          const sha = await remote.api.upload(remote.repo, content, options.signal);
          if (sha === null) skipped.push({ path, reason: "too-big" });
          else batch.push({ path: at, mode, sha });
          bytes += content.length;
        }
      }
    }
    done += 1;
    options.onProgress(done, total);
    if (texts > mostText || bytes > mostBytes || batch.length >= 500) {
      known = await remote.save(known, batch, message);
      batch = [];
      texts = 0;
      bytes = 0;
    }
  }
  const gone = plan.removed.map((path): TreeChange => ({ path, mode: "100644", sha: null }));
  // The record comes with the last commit, so a copy that broke off is not taken for a whole one.
  batch = batch.filter((change) => change !== first);
  await remote.save(
    known,
    [...batch, ...gone, { path: recordPath(folder), mode: "100644", content: text }],
    message,
  );
  return skipped;
}

export async function copyToGitHub(
  remote: Remote,
  agent: Agent,
  scan: Scan,
  options: CopyOptions,
): Promise<readonly SkippedFile[]> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await copyOnce(remote, agent, scan, options);
    } catch (error) {
      if ((await stat(fullPath(agent.folder)).catch(() => null)) === null) throw new AgentFailure("missing");
      // Another computer saved its agents meanwhile: look again and put this copy on top.
      remote.forget();
      if (!(error instanceof Behind) || attempt >= 4) throw error;
      await Bun.sleep(attempt * 200);
    }
  }
}
