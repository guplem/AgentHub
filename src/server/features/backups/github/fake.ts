// A GitHub in memory, for the tests, the demo and the captures (`AGENTHUB_GITHUB=fake`). It answers
// the calls of `login.ts` and `api.ts` as GitHub does.
import type { RemoteTree } from "./api.ts";
import { blobName, clearWay } from "./remote.ts";
import type { Fetch } from "./login.ts";

interface FakeCommit {
  readonly tree: string;
  readonly parent: string | null;
  readonly message: string;
  readonly at: string;
}

interface FakeRepository {
  name: string;
  private: boolean;
  head: string;
  readonly commits: Map<string, FakeCommit>;
}

export interface FakeGitHub {
  fetch: Fetch;
  readonly repositories: Map<string, FakeRepository>;
  // What the person does on GitHub's page.
  login: "waiting" | "approved" | "refused";
  // Answers every call with this instead, such as an error.
  broken: (() => Response | Promise<Response>) | null;
  now: () => Date;
  // The calls that were made, such as "POST /git/blobs".
  readonly calls: string[];
  readonly files: (name: string) => Record<string, string>;
}

export const fakeToken = "fake-token-of-the-demo";

export function fakeGitHub(): FakeGitHub {
  const blobs = new Map<string, Uint8Array>();
  const trees = new Map<string, RemoteTree>();
  const repositories = new Map<string, FakeRepository>();
  const save = (bytes: Uint8Array): string => {
    const name = blobName(bytes);
    blobs.set(name, bytes);
    return name;
  };
  const saveTree = (files: RemoteTree): string => {
    const text = [...files]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([path, file]) => `${path} ${file.sha} ${file.mode}`);
    const name = blobName(`tree ${text.join("\n")}`);
    trees.set(name, files);
    return name;
  };
  const addCommit = (repo: FakeRepository, tree: string, parent: string | null, message: string): string => {
    const at = fake.now().toISOString();
    const name = blobName(`${tree} ${String(parent)} ${message} ${at} ${String(repo.commits.size)}`);
    repo.commits.set(name, { tree, parent, message, at });
    return name;
  };
  const about = (repo: FakeRepository): object => ({
    name: repo.name,
    private: repo.private,
    default_branch: "main",
    owner: { login: "ana" },
  });
  const say = (value: unknown, status = 200): Response => Response.json(value, { status });

  const login = (path: string): Response => {
    if (path === "/login/device/code") {
      const link = "https://github.com/login/device";
      return say({
        device_code: "d",
        user_code: "WDJB-MJHT",
        verification_uri: link,
        expires_in: 900,
        interval: 1,
      });
    }
    if (fake.login === "approved") return say({ access_token: fakeToken });
    return say({ error: fake.login === "refused" ? "access_denied" : "authorization_pending" });
  };

  const inRepository = (
    repo: FakeRepository,
    method: string,
    path: string,
    query: URLSearchParams,
    body: Body,
  ): Response => {
    if (path === "") return say(about(repo));
    if (path === "/contents/README.md") {
      const readme = { sha: save(Buffer.from(body.content ?? "", "base64")), mode: "100644" };
      repo.head = addCommit(repo, saveTree(new Map([["README.md", readme]])), null, "Agent Hub");
      return say({}, 201);
    }
    if (repo.head === "") return say({ message: "Git Repository is empty." }, 409);
    if (path === "/git/ref/heads/main") return say({ object: { sha: repo.head } });
    if (path === "/git/blobs") return say({ sha: save(Buffer.from(body.content ?? "", "base64")) }, 201);
    if (path === "/git/trees" && method === "POST") {
      const files: RemoteTree = new Map(trees.get(body.base_tree ?? ""));
      // GitHub does not say in which order it works, so the removals come last: the hardest case.
      const entries = body.tree as TreeEntry[];
      for (const entry of [...entries].sort((a, b) => Number(a.sha === null) - Number(b.sha === null))) {
        if (entry.sha === null && !files.delete(entry.path)) return say({ message: "no such file" }, 422);
        if (entry.sha === null) continue;
        const sha = entry.sha ?? save(new TextEncoder().encode(entry.content));
        if (!blobs.has(sha)) return say({ message: "no such blob" }, 422);
        clearWay(files, entry.path);
        files.set(entry.path, { sha, mode: entry.mode });
      }
      return say({ sha: saveTree(files) }, 201);
    }
    if (path === "/git/commits" && method === "POST") {
      return say(
        { sha: addCommit(repo, body.tree as string, body.parents?.[0] ?? null, body.message ?? "") },
        201,
      );
    }
    if (path === "/git/refs/heads/main") {
      if (repo.commits.get(body.sha ?? "")?.parent !== repo.head)
        return say({ message: "not a fast forward" }, 422);
      repo.head = body.sha ?? "";
      return say({ object: { sha: repo.head } });
    }
    if (path === "/commits") {
      const under = (tree: string): string =>
        JSON.stringify(
          [...(trees.get(tree) ?? [])].filter(([at]) => at.startsWith(`${query.get("path") ?? ""}/`)).sort(),
        );
      const list: object[] = [];
      const from = query.get("sha") ?? "main";
      for (let sha: string | null = from === "main" ? repo.head : from; sha !== null;) {
        const commit: FakeCommit | undefined = repo.commits.get(sha);
        if (commit === undefined) break;
        const before = commit.parent === null ? "[]" : under(repo.commits.get(commit.parent)?.tree ?? "");
        if (under(commit.tree) !== before)
          list.push({ sha, commit: { message: commit.message, committer: { date: commit.at } } });
        sha = commit.parent;
      }
      const page = Number(query.get("page") ?? "1");
      return say(list.slice((page - 1) * 100, page * 100));
    }
    const [, kind, name = ""] = /^\/git\/(commits|trees|blobs)\/(\w+)$/.exec(path) ?? [];
    if (kind === "commits") return say({ sha: name, tree: { sha: repo.commits.get(name)?.tree ?? "" } });
    if (kind === "trees") {
      const tree = [...(trees.get(name) ?? [])].map(([at, file]) => ({ path: at, type: "blob", ...file }));
      return say({ tree, truncated: false });
    }
    const bytes = blobs.get(name);
    return bytes === undefined ? say({ message: "Not Found" }, 404) : new Response(new Uint8Array(bytes));
  };

  const fake: FakeGitHub = {
    repositories,
    login: "waiting",
    broken: null,
    now: () => new Date(),
    calls: [],
    files: (name) => {
      const repo = repositories.get(name);
      const files = trees.get(repo?.commits.get(repo.head)?.tree ?? "") ?? new Map<string, never>();
      return Object.fromEntries(
        [...files].map(([path, file]) => [path, new TextDecoder().decode(blobs.get(file.sha))]),
      );
    },
    fetch: async (url, init) => {
      const { hostname, pathname, searchParams } = new URL(url);
      const method = init.method ?? "GET";
      if (fake.broken !== null) return fake.broken();
      if (hostname === "github.com") return login(pathname);
      if (new Headers(init.headers).get("authorization") !== `Bearer ${fakeToken}`) return say({}, 401);
      const body = (typeof init.body === "string" ? JSON.parse(init.body) : {}) as Body;
      if (pathname === "/user") return say({ login: "ana" });
      if (pathname === "/user/repos") {
        const repo: FakeRepository = {
          name: body.name ?? "",
          private: body.private === true,
          head: "",
          commits: new Map(),
        };
        const readme = new Map([["README.md", { sha: save(new TextEncoder().encode("#")), mode: "100644" }]]);
        repo.head = addCommit(repo, saveTree(readme), null, "Initial commit");
        repositories.set(repo.name, repo);
        return say(about(repo), 201);
      }
      const [, name = "", rest = ""] = /^\/repos\/ana\/([^/]+)(.*)$/.exec(pathname) ?? [];
      fake.calls.push(`${method} ${rest}`);
      const repo = repositories.get(name);
      return repo === undefined
        ? say({ message: "Not Found" }, 404)
        : inRepository(repo, method, rest, searchParams, body);
    },
  };
  return fake;
}

interface TreeEntry {
  readonly path: string;
  readonly mode: string;
  readonly content?: string;
  readonly sha?: string | null;
}

interface Body {
  readonly name?: string;
  readonly private?: boolean;
  readonly content?: string;
  readonly base_tree?: string;
  readonly tree?: string | TreeEntry[];
  readonly parents?: string[];
  readonly message?: string;
  readonly sha?: string;
}
