// What Agent Hub knows about its repository: the newest commit and every file in it. It asks GitHub
// again only when the newest commit is not the one it knows.
import { PlaceFailure } from "../problems.ts";
import { CopyRecord, recordsFolder, type FoundCopy } from "../place.ts";
import type { GitHubApi, RemoteTree, RepositoryName, TreeChange } from "./api.ts";

export interface Known {
  readonly commit: string;
  readonly tree: string;
  readonly files: RemoteTree;
}

export const recordPath = (folder: string): string => `${recordsFolder}/${folder}.json`;

export class Remote {
  readonly repo: RepositoryName;
  readonly api: GitHubApi;
  #known: Known | null = null;
  // The records by the name of their bytes, which never change.
  readonly #records = new Map<string, CopyRecord | null>();

  constructor(api: GitHubApi, repo: RepositoryName) {
    this.api = api;
    this.repo = repo;
  }

  forget(): void {
    this.#known = null;
  }

  async now(): Promise<Known> {
    const head = await this.api.head(this.repo);
    if (head === null) throw new PlaceFailure("changed");
    if (this.#known?.commit !== head) this.#known = await this.at(head);
    return this.#known;
  }

  async at(commit: string): Promise<Known> {
    const tree = await this.api.commitTree(this.repo, commit);
    return { commit, tree, files: await this.api.tree(this.repo, tree) };
  }

  // Saves the changes on top of what is known. `files` of the answer holds them.
  async save(on: Known, changes: readonly TreeChange[], message: string): Promise<Known> {
    const made = await this.api.commit(this.repo, on, changes, message);
    const files: RemoteTree = new Map(on.files);
    for (const change of changes) {
      if (change.sha === null) files.delete(change.path);
      else files.set(change.path, { sha: change.sha ?? blobName(change.content ?? ""), mode: change.mode });
    }
    this.#known = { ...made, files };
    return this.#known;
  }

  async record(known: Known, folder: string): Promise<CopyRecord | null> {
    const file = known.files.get(recordPath(folder));
    if (file === undefined) return null;
    const found = this.#records.get(file.sha);
    if (found !== undefined) return found;
    const text = new TextDecoder().decode(await this.api.download(this.repo, file.sha));
    let record: CopyRecord | null;
    try {
      record = CopyRecord.parse(JSON.parse(text));
    } catch {
      record = null;
    }
    this.#records.set(file.sha, record);
    return record;
  }

  // Every agent that has a copy here.
  async copies(known: Known): Promise<FoundCopy[]> {
    const folders = new Set<string>();
    for (const path of known.files.keys()) {
      const slash = path.indexOf("/");
      if (slash > 0 && !path.startsWith(".")) folders.add(path.slice(0, slash));
    }
    const found: FoundCopy[] = [];
    for (const folder of folders) found.push({ folder, record: await this.record(known, folder) });
    return found;
  }
}

// The name that git gives to these bytes.
export function blobName(content: string | Uint8Array): string {
  const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
  return new Bun.CryptoHasher("sha1")
    .update(`blob ${String(bytes.length)}\0`)
    .update(bytes)
    .digest("hex");
}

export const recordText = (record: CopyRecord): string => `${JSON.stringify(record, null, 2)}\n`;
