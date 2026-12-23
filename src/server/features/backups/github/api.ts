// The few calls of the GitHub API that the backup needs. It uses the API and no git program, so there
// is nothing to install, and every problem comes as a clear answer.
import { z } from "zod";
import { PlaceFailure, Stopped } from "../problems.ts";
import type { Fetch } from "./login.ts";

const Repository = z.object({
  name: z.string(),
  private: z.boolean(),
  default_branch: z.string(),
  owner: z.object({ login: z.string() }),
});
const TreeAnswer = z.object({
  truncated: z.boolean().optional(),
  tree: z.array(z.object({ path: z.string(), mode: z.string(), type: z.string(), sha: z.string() })),
});
const Sha = z.object({ sha: z.string() });
const Commit = z.object({ sha: z.string(), tree: Sha });

export interface RemoteFile {
  readonly sha: string;
  readonly mode: string;
}
// Every file of the repository at one commit, by path.
export type RemoteTree = Map<string, RemoteFile>;

export interface TreeChange {
  readonly path: string;
  readonly mode: string;
  // The content of a small text, or the name of bytes that GitHub has. Null removes the file.
  readonly content?: string;
  readonly sha?: string | null;
}

export interface RepositoryName {
  readonly owner: string;
  readonly name: string;
  readonly branch: string;
}

export interface ListedCommit {
  readonly sha: string;
  readonly at: string;
  readonly message: string;
}

// Another computer saved something at the same time.
export class Behind extends Error {}

const minuteMs = 60_000;

// How long GitHub asks to wait, or null when the answer is not about waiting. `text` is the body: the
// limit on many saves in a short time can come with no header.
export function waitAsked(response: Response, now: number, text = ""): number | null {
  if (response.status !== 403 && response.status !== 429) return null;
  const after = Number(response.headers.get("retry-after") ?? "");
  if (after > 0) return after * 1000;
  if (response.headers.get("x-ratelimit-remaining") === "0") {
    const reset = Number(response.headers.get("x-ratelimit-reset") ?? "") * 1000;
    return Math.max(minuteMs, reset - now);
  }
  return response.status === 429 || /rate limit/i.test(text) ? minuteMs : null;
}

export class GitHubApi {
  readonly #fetch: Fetch;
  readonly #token: () => Promise<string | null>;

  constructor(fetch: Fetch, token: () => Promise<string | null>) {
    this.#fetch = fetch;
    this.#token = token;
  }

  async user(): Promise<string> {
    return (await this.#json("GET", "/user", z.object({ login: z.string() }))).login;
  }

  // The repository, or null when there is none with that name.
  async repository(owner: string, name: string): Promise<(RepositoryName & { private: boolean }) | null> {
    const response = await this.#call("GET", `/repos/${owner}/${encodeURIComponent(name)}`);
    if (response.status === 404) return null;
    const found = Repository.parse(await this.#read(response));
    return {
      owner: found.owner.login,
      name: found.name,
      branch: found.default_branch,
      private: found.private,
    };
  }

  async createRepository(name: string, description: string): Promise<RepositoryName> {
    const body = { name, description, private: true, auto_init: true, has_issues: false, has_wiki: false };
    const made = await this.#json("POST", "/user/repos", Repository, body);
    return { owner: made.owner.login, name: made.name, branch: made.default_branch };
  }

  // Gives an empty repository its first commit. Nothing else works in one without it.
  async firstFile(repo: RepositoryName, text: string): Promise<void> {
    const body = { message: "Agent Hub", content: Buffer.from(text).toString("base64") };
    await this.#read(await this.#call("PUT", `${at(repo)}/contents/README.md`, body));
  }

  // The newest commit, or null when the repository is gone.
  async head(repo: RepositoryName): Promise<string | null> {
    const response = await this.#call("GET", `${at(repo)}/git/ref/heads/${repo.branch}`);
    if (response.status === 404 || response.status === 409) return null;
    return z.object({ object: Sha }).parse(await this.#read(response)).object.sha;
  }

  async commitTree(repo: RepositoryName, commit: string): Promise<string> {
    return (await this.#json("GET", `${at(repo)}/git/commits/${commit}`, Commit)).tree.sha;
  }

  async tree(repo: RepositoryName, sha: string): Promise<RemoteTree> {
    const whole = await this.#json("GET", `${at(repo)}/git/trees/${sha}?recursive=1`, TreeAnswer);
    const files: RemoteTree = new Map();
    if (whole.truncated !== true) {
      for (const { path, mode, type, sha: blob } of whole.tree)
        if (type === "blob") files.set(path, { sha: blob, mode });
      return files;
    }
    // Too many files for one answer: folder by folder.
    const visit = async (tree: string, above: string): Promise<void> => {
      const part = await this.#json("GET", `${at(repo)}/git/trees/${tree}`, TreeAnswer);
      for (const entry of part.tree) {
        if (entry.type === "tree") await visit(entry.sha, `${above}${entry.path}/`);
        else if (entry.type === "blob")
          files.set(`${above}${entry.path}`, { sha: entry.sha, mode: entry.mode });
      }
    };
    await visit(sha, "");
    return files;
  }

  async download(repo: RepositoryName, sha: string): Promise<Uint8Array> {
    const accept = "application/vnd.github.raw+json";
    const response = await this.#call("GET", `${at(repo)}/git/blobs/${sha}`, undefined, accept);
    if (!response.ok) await this.#read(response);
    try {
      return new Uint8Array(await response.arrayBuffer());
    } catch {
      throw new PlaceFailure("offline");
    }
  }

  // Null when GitHub does not take a file of this size.
  async upload(repo: RepositoryName, bytes: Uint8Array, signal?: AbortSignal): Promise<string | null> {
    const body = { content: Buffer.from(bytes).toString("base64"), encoding: "base64" };
    const response = await this.#call("POST", `${at(repo)}/git/blobs`, body, undefined, signal);
    if (response.status === 413 || response.status === 422) return null;
    return Sha.parse(await this.#read(response)).sha;
  }

  // Saves the changes as one commit on top of `parent`. Throws `Behind` when the parent is no longer
  // the newest one.
  async commit(
    repo: RepositoryName,
    parent: { readonly commit: string; readonly tree: string },
    changes: readonly TreeChange[],
    message: string,
  ): Promise<{ commit: string; tree: string }> {
    const entries = changes.map((change) => ({ ...change, type: "blob" }));
    const tree = await this.#json("POST", `${at(repo)}/git/trees`, Sha, {
      base_tree: parent.tree,
      tree: entries,
    });
    const made = await this.#json("POST", `${at(repo)}/git/commits`, Sha, {
      message,
      tree: tree.sha,
      parents: [parent.commit],
    });
    const ref = `${at(repo)}/git/refs/heads/${repo.branch}`;
    const moved = await this.#call("PATCH", ref, { sha: made.sha, force: false });
    if (moved.status === 422 || moved.status === 409) throw new Behind();
    await this.#read(moved);
    return { commit: made.sha, tree: tree.sha };
  }

  // One page of the commits that changed `path`, newest first, from `from` (or the newest) back. A page
  // of fewer than 100 is the last.
  async commitsOf(
    repo: RepositoryName,
    path: string,
    page: number,
    from: string = repo.branch,
  ): Promise<ListedCommit[]> {
    const Listed = z.array(
      z.object({
        sha: z.string(),
        commit: z.object({ message: z.string(), committer: z.object({ date: z.string() }) }),
      }),
    );
    const query = new URLSearchParams({ path, sha: from, per_page: "100", page: String(page) });
    const list = await this.#json("GET", `${at(repo)}/commits?${query.toString()}`, Listed);
    return list.map(({ sha, commit }) => ({ sha, at: commit.committer.date, message: commit.message }));
  }

  async #json<T>(method: string, path: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
    return schema.parse(await this.#read(await this.#call(method, path, body)));
  }

  // The answer as JSON. An error answer becomes the problem of the place.
  async #read(response: Response): Promise<unknown> {
    if (response.ok) {
      return response.json().catch(() => {
        throw new PlaceFailure("offline");
      });
    }
    const wait = waitAsked(response, Date.now(), await response.text().catch(() => ""));
    if (wait !== null) throw new PlaceFailure("slow", wait);
    if (response.status === 401) throw new PlaceFailure("signed-out");
    if (response.status >= 500) throw new PlaceFailure("offline");
    if (response.status === 404) throw new PlaceFailure("changed");
    throw new PlaceFailure("cannot-write");
  }

  async #call(
    method: string,
    path: string,
    body?: unknown,
    accept = "application/vnd.github+json",
    signal?: AbortSignal,
  ): Promise<Response> {
    const token = await this.#token();
    if (token === null) throw new PlaceFailure("signed-out");
    const sent = body === undefined ? undefined : JSON.stringify(body);
    // A large file on a slow line takes long: at least 50 KB in a second.
    const limit = AbortSignal.timeout(5 * minuteMs + (sent?.length ?? 0) / 50);
    try {
      return await this.#fetch(`https://api.github.com${path}`, {
        method,
        headers: {
          accept,
          authorization: `Bearer ${token}`,
          "x-github-api-version": "2022-11-28",
          "user-agent": "agent-hub",
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(sent === undefined ? {} : { body: sent }),
        signal: signal === undefined ? limit : AbortSignal.any([limit, signal]),
      });
    } catch {
      if (signal?.aborted === true) throw new Stopped();
      throw new PlaceFailure("offline");
    }
  }
}

const at = (repo: RepositoryName): string => `/repos/${repo.owner}/${repo.name}`;
