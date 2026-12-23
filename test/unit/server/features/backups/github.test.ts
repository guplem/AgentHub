import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { chmod, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Agent } from "../../../../../src/shared/agents.ts";
import {
  FoundBackup,
  GitHubStatus,
  RestoreStatus,
  type BackupsView,
} from "../../../../../src/shared/backups.ts";
import { waitAsked } from "../../../../../src/server/features/backups/github/api.ts";
import { isSecret } from "../../../../../src/server/features/backups/github/copy.ts";
import { fakeToken, type FakeGitHub } from "../../../../../src/server/features/backups/github/fake.ts";
import { commitMessage, fakeOf } from "../../../../../src/server/features/backups/github/index.ts";
import { hasOwnRemote } from "../../../../../src/server/features/backups/github/own-remote.ts";
import { tokenStore } from "../../../../../src/server/features/backups/github/token.ts";
import { agenthubPaths } from "../../../../../src/server/state/paths.ts";
import { put, read, tempFolder } from "./disk.ts";
import { startHub, type Hub } from "./hub.ts";

let root = "";
let remove: () => Promise<void>;
let hub: Hub;
let github: FakeGitHub;

beforeEach(async () => {
  ({ path: root, remove } = await tempFolder());
  hub = await startHub(root);
  github = fakeOf(hub.app.services)!;
});
afterEach(async () => {
  await hub.app.stop();
  await remove();
});

const repository = "agent-hub-backup";
const files = { "AGENTS.md": "Hola, soy Clase", "memory/año.md": "uno" };
const safe = (view: BackupsView): boolean => view.state === "safe";
const saved = (): Record<string, string> => github.files(repository);
const status = async (): Promise<GitHubStatus> =>
  GitHubStatus.parse(await (await hub.call("GET", "/api/backups/github")).json());

async function untilStatus(state: GitHubStatus["state"]): Promise<GitHubStatus> {
  for (let tries = 0; tries < 500; tries += 1) {
    const now = await status();
    if (now.state === state) return now;
    await Bun.sleep(10);
  }
  throw new Error(`The login never got to "${state}"`);
}

async function connect(): Promise<BackupsView> {
  github.login = "approved";
  await hub.call("POST", "/api/backups/github/connect", {});
  return hub.until((view) => view.places.some((place) => place.kind === "github" && place.problem === null));
}

async function connected(name = "Clase"): Promise<Agent> {
  const agent = await hub.addAgent(name, files);
  await connect();
  await hub.until(safe);
  return agent;
}

test("the person types a code, and every agent goes to a private repository", async () => {
  const agent = await hub.addAgent("Clase", files);
  await hub.call("POST", "/api/backups/github/connect", {});
  expect(await untilStatus("code")).toEqual({
    state: "code",
    code: "WDJB-MJHT",
    link: "https://github.com/login/device",
    problem: null,
  });
  github.login = "approved";
  const view = await hub.until(safe);
  expect(view.places).toMatchObject([
    { kind: "github", path: `ana/${repository}`, link: `https://github.com/ana/${repository}` },
  ]);
  expect(github.repositories.get(repository)?.private).toBe(true);
  expect(saved()).toMatchObject({
    "Clase/AGENTS.md": "Hola, soy Clase",
    "Clase/memory/año.md": "uno",
  });
  expect(JSON.parse(saved()[".agent-hub/Clase.json"]!)).toMatchObject({ id: agent.id, name: "Clase" });
  await untilStatus("idle");
});

test("a change goes up as one commit with plain words, and nothing goes up without a change", async () => {
  const agent = await connected();
  const repo = github.repositories.get(repository)!;
  await writeFile(join(agent.folder, "exports.bin"), Buffer.from([0, 1, 2, 255]));
  await rm(join(agent.folder, "memory"), { recursive: true });
  await hub.until(() => "Clase/exports.bin" in saved() && !("Clase/memory/año.md" in saved()));
  expect(repo.commits.get(repo.head)?.message).toMatch(/^Clase: \d files? saved$/);
  await hub.until(safe);
  const head = repo.head;
  await hub.call("POST", "/api/backups/now", {});
  await hub.until(safe);
  await Bun.sleep(100);
  expect(repo.head).toBe(head);
});

test("a login that is refused says so, and one that is stopped leaves nothing", async () => {
  github.login = "refused";
  await hub.call("POST", "/api/backups/github/connect", {});
  expect((await untilStatus("failed")).problem).toBe("refused");
  github.login = "waiting";
  await hub.call("POST", "/api/backups/github/connect", {});
  await untilStatus("code");
  const stopped = await hub.call("DELETE", "/api/backups/github/connect");
  expect(GitHubStatus.parse(await stopped.json()).state).toBe("idle");
  github.login = "approved";
  await Bun.sleep(200);
  expect((await hub.view()).places).toEqual([]);
  expect(github.repositories.size).toBe(0);
});

test("an agent with its own repository is left alone, and that is no problem", async () => {
  const agent = await hub.addAgent("Empleo", files);
  await put(agent.folder, {
    ".git/config": '[core]\n\tbare = false\n[remote "origin"]\n\turl = git@github.com:ana/empleo.git\n',
  });
  await hub.addAgent("Clase", files);
  await connect();
  const view = await hub.until(safe);
  expect(view.agents.find((each) => each.name === "Empleo")).toMatchObject({ ownCopy: true, problem: null });
  expect(Object.keys(saved()).some((path) => path.startsWith("Empleo/"))).toBe(false);
  expect(await readdir(join(agent.folder, ".git"))).toEqual(["config"]);
  // A backup folder still gets it.
  await hub.addPlace();
  await hub.until((now) => safe(now) && existsSync(join(hub.backup, "Empleo", "AGENTS.md")));
});

test("only a repository with a remote counts as an own copy", async () => {
  const folder = join(root, "one");
  await put(folder, { "a.md": "a" });
  expect(await hasOwnRemote(folder)).toBe(false);
  await put(folder, { ".git/config": '[core]\n\tbare = false\n[branch "main"]\n\tremote = origin\n' });
  expect(await hasOwnRemote(folder)).toBe(false);
  await put(folder, { ".git/config": '[core]\r\n[remote "o"]\r\n\turl = https://example.com/x.git\r\n' });
  expect(await hasOwnRemote(folder)).toBe(true);
  const linked = join(root, "two");
  await put(linked, { ".git": `gitdir: ${join(folder, ".git", "worktrees", "two")}\n` });
  await put(folder, { ".git/worktrees/two/commondir": "../..\n" });
  expect(await hasOwnRemote(linked)).toBe(true);
});

test("files with passwords stay on the computer, and the page says so", async () => {
  const agent = await connected();
  await put(agent.folder, { ".env": "KEY=1", ".env.example": "KEY=", "keys/id_rsa": "x", "z.md": "z" });
  const view = await hub.until(
    (now) => safe(now) && "Clase/z.md" in saved() && now.agents[0]?.skipped.length === 2,
  );
  expect(Object.keys(saved())).toContain("Clase/.env.example");
  expect(JSON.stringify(saved())).not.toContain("KEY=1");
  expect(view.agents[0]?.skipped.map((file) => [file.path, file.reason])).toEqual([
    [".env", "secret"],
    ["keys/id_rsa", "secret"],
  ]);
  expect(isSecret("a/server.PEM")).toBe(true);
  for (const name of [
    "credentials.json",
    "token.json",
    "secrets.yaml",
    "service-account.json",
    ".git-credentials",
    ".pypirc",
    ".envrc",
    "prod.env",
    "id_ed25519_work",
  ])
    expect([name, isSecret(name)]).toEqual([name, true]);
  for (const name of [
    "environment.md",
    "env.md",
    "id_rsa.pub",
    "my token.md",
    "secretary.json",
    ".env.example",
  ])
    expect([name, isSecret(name)]).toEqual([name, false]);
});

test("a repository that became public gets nothing more", async () => {
  const agent = await connected();
  github.repositories.get(repository)!.private = false;
  await writeFile(join(agent.folder, "private.md"), "secret things");
  const view = await hub.until((now) => now.state === "problem");
  expect(view.places[0]?.problem).toBe("public");
  expect(saved()["Clase/private.md"]).toBeUndefined();
});

test("no network is calm, a lost login needs the person, and signing in again goes on", async () => {
  const agent = await connected();
  github.broken = () => Promise.reject(new Error("no network"));
  await writeFile(join(agent.folder, "a.md"), "a");
  expect((await hub.until((view) => view.state === "offline")).places[0]?.problem).toBe("offline");
  github.broken = () => Response.json({ message: "Bad credentials" }, { status: 401 });
  await hub.until((view) => view.places[0]?.problem === "signed-out" && view.state === "problem");
  github.broken = null;
  const view = await connect();
  expect(view.places).toHaveLength(1);
  await hub.until((now) => safe(now) && saved()["Clase/a.md"] === "a");
});

test("GitHub's own wait is kept", () => {
  const answer = (code: number, headers: Record<string, string> = {}): number | null =>
    waitAsked(new Response("", { status: code, headers }), 1_000_000);
  expect(answer(403, { "retry-after": "30" })).toBe(30_000);
  expect(answer(403, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1300" })).toBe(300_000);
  expect(answer(429)).toBe(60_000);
  expect(answer(403)).toBeNull();
  expect(answer(500)).toBeNull();
  const quiet = new Response("", { status: 403, headers: { "x-ratelimit-remaining": "4000" } });
  expect(waitAsked(quiet, 0, "You have exceeded a secondary rate limit.")).toBe(60_000);
});

test("another computer that saves at the same time loses nothing", async () => {
  const agent = await connected();
  const repo = github.repositories.get(repository)!;
  const usual = github.fetch;
  const other = async (path: string, body: object, method = "POST"): Promise<string> => {
    const init = { method, headers: { authorization: `Bearer ${fakeToken}` }, body: JSON.stringify(body) };
    const answer = await usual(`https://api.github.com/repos/ana/${repository}${path}`, init);
    return ((await answer.json()) as { sha: string }).sha;
  };
  // The other computer saves just before this one moves the branch.
  let raced = false;
  github.fetch = async (url, init) => {
    if (!raced && init.method === "PATCH") {
      raced = true;
      const head = repo.commits.get(repo.head)!;
      const entry = { path: "Otra/a.md", mode: "100644", type: "blob", content: "from the other computer" };
      const tree = await other("/git/trees", { base_tree: head.tree, tree: [entry] });
      const made = await other("/git/commits", { message: "Otra", tree, parents: [repo.head] });
      await other("/git/refs/heads/main", { sha: made }, "PATCH");
    }
    return usual(url, init);
  };
  await writeFile(join(agent.folder, "b.md"), "b");
  await hub.until(() => saved()["Clase/b.md"] === "b");
  expect(saved()["Otra/a.md"]).toBe("from the other computer");
  expect(raced).toBe(true);
});

test("a renamed agent moves on GitHub, with nothing sent twice", async () => {
  const agent = await connected();
  await writeFile(join(agent.folder, "foto.png"), Buffer.from([0, 9, 9]));
  await hub.until((view) => safe(view) && "Clase/foto.png" in saved());
  github.calls.length = 0;
  await hub.call("PATCH", `/api/agents/${agent.id}`, { name: "Aula" });
  await hub.until(() => "Aula/foto.png" in saved());
  expect(Object.keys(saved()).filter((path) => path.includes("Clase"))).toEqual([]);
  expect(github.calls).not.toContain("POST /git/blobs");
});

async function restoreFromGitHub(day: string | null, key = "Clase"): Promise<string> {
  const to = { kind: "new", parent: join(root, "nuevo") };
  const body = { source: { kind: "github" }, key, day, to };
  expect((await hub.call("POST", "/api/backups/restore", body)).status).toBe(200);
  for (;;) {
    const now = RestoreStatus.parse(await (await hub.call("GET", "/api/backups/restore")).json());
    if (now.state !== "running") {
      expect(now).toMatchObject({ state: "done", skipped: [] });
      const list = (await (await hub.call("GET", "/api/agents")).json()) as { agent: Agent }[];
      return list.find((entry) => entry.agent.id === now.agentId)!.agent.folder;
    }
    await Bun.sleep(10);
  }
}

test("a new computer finds the agents on GitHub and brings one back, also from an earlier day", async () => {
  github.now = () => new Date(Date.now() - 2 * 24 * 60 * 60_000);
  const agent = await connected();
  await writeFile(join(agent.folder, "foto.bin"), Buffer.from([0, 200, 255]));
  await hub.until((view) => safe(view) && "Clase/foto.bin" in saved());
  github.now = () => new Date();
  await writeFile(join(agent.folder, "memory", "año.md"), "dos");
  await hub.until((view) => safe(view) && saved()["Clase/memory/año.md"] === "dos");

  const kept = github;
  await hub.app.stop();
  await rm(join(root, "home"), { recursive: true });
  await rm(agent.folder, { recursive: true });
  hub = await startHub(root);
  fakeOf(hub.app.services)!.fetch = (url, init) => kept.fetch(url, init);
  await connect();
  const answer = await hub.call("POST", "/api/backups/restore/find", { kind: "github" });
  const [found] = FoundBackup.parse(await answer.json()).agents;
  expect(found).toMatchObject({ key: "Clase", name: "Clase", agentId: agent.id });
  expect(found?.days).toHaveLength(2);
  expect(found?.sameAsNewest).toBe(found!.days[0]);

  const newest = await restoreFromGitHub(null);
  expect((await read(newest))["memory/año.md"]).toBe("dos");
  expect([...(await readFile(join(newest, "foto.bin")))]).toEqual([0, 200, 255]);
  const earlier = await restoreFromGitHub(found!.days[1]!);
  expect((await read(earlier))["memory/año.md"]).toBe("uno");
  // The newest copy goes on in its own place, and the earlier one gets another.
  await hub.until((view) => safe(view) && "Clase (2)/AGENTS.md" in saved());
});

async function rename(agent: Agent, from: string, to: string): Promise<void> {
  await hub.call("PATCH", `/api/agents/${agent.id}`, { name: to });
  await hub.until((view) => safe(view) && `${to}/AGENTS.md` in saved() && !(`${from}/AGENTS.md` in saved()));
}

async function foundOnGitHub(name: string): Promise<FoundBackup["agents"][number]> {
  const answer = await hub.call("POST", "/api/backups/restore/find", { kind: "github" });
  return FoundBackup.parse(await answer.json()).agents.find((agent) => agent.name === name)!;
}

const daysAgo = (count: number) => (): Date => new Date(Date.now() - count * 24 * 60 * 60_000);

test("the days before a change of name come back too", async () => {
  github.now = daysAgo(4);
  const agent = await connected();
  github.now = daysAgo(2);
  await rename(agent, "Clase", "Aula");
  // Another agent takes the old name. Its days are its own.
  github.now = daysAgo(1);
  await hub.addAgent("Clase", { "AGENTS.md": "otra" });
  await hub.until((view) => safe(view) && saved()["Clase/AGENTS.md"] === "otra");
  github.now = () => new Date();
  await writeFile(join(agent.folder, "memory", "año.md"), "dos");
  await hub.until((view) => safe(view) && saved()["Aula/memory/año.md"] === "dos");

  const found = await foundOnGitHub("Aula");
  expect(found.days).toHaveLength(3);
  expect(found.sameAsNewest).toBe(found.days[0]!);
  const first = await read(await restoreFromGitHub(found.days[2]!, "Aula"));
  expect(first).toMatchObject(files);
});

test("an agent that takes a name gets no day of the agent that had it before", async () => {
  github.now = daysAgo(8);
  const second = await connected("Clase");
  github.now = daysAgo(7);
  const first = await hub.addAgent("Aula", { "AGENTS.md": "otra" });
  await hub.until((view) => safe(view) && "Aula/AGENTS.md" in saved());
  github.now = daysAgo(5);
  await rename(first, "Aula", "Otra");
  github.now = daysAgo(3);
  await rename(second, "Clase", "Aula");
  github.now = daysAgo(1);
  await hub.addAgent("Clase", { "AGENTS.md": "nueva" });
  await hub.until((view) => safe(view) && saved()["Clase/AGENTS.md"] === "nueva");

  const { days } = await foundOnGitHub("Aula");
  expect(days).toHaveLength(2);
  for (const day of days) expect(await read(await restoreFromGitHub(day, "Aula"))).toMatchObject(files);
  expect((await foundOnGitHub("Otra")).days).toHaveLength(2);
  expect((await foundOnGitHub("Clase")).days).toHaveLength(1);
});

test("an agent in a folder that another one left empty starts its own days", async () => {
  github.now = daysAgo(3);
  const agent = await connected();
  await writeFile(join(agent.folder, ".env"), "KEY=1");
  await rm(join(agent.folder, "AGENTS.md"));
  await rm(join(agent.folder, "memory"), { recursive: true });
  await hub.until(() => !Object.keys(saved()).some((path) => path.startsWith("Clase/")));
  await hub.call("DELETE", `/api/agents/${agent.id}`);
  github.now = () => new Date();
  await hub.addAgent("Clase", { "AGENTS.md": "nueva" });
  await hub.until((view) => safe(view) && saved()["Clase/AGENTS.md"] === "nueva");
  expect((await foundOnGitHub("Clase")).days).toHaveLength(1);
});

test("a name that comes back gives each day the files it had", async () => {
  github.now = daysAgo(6);
  const agent = await connected();
  github.now = daysAgo(4);
  await rename(agent, "Clase", "Aula");
  github.now = daysAgo(2);
  await writeFile(join(agent.folder, "memory", "año.md"), "dos");
  await hub.until((view) => safe(view) && saved()["Aula/memory/año.md"] === "dos");
  github.now = () => new Date();
  await rename(agent, "Aula", "Clase");

  const { days } = await foundOnGitHub("Clase");
  expect(days).toHaveLength(4);
  const texts: (string | undefined)[] = [];
  for (const day of days) texts.push((await read(await restoreFromGitHub(day)))["memory/año.md"]);
  expect(texts).toEqual(["dos", "dos", "uno", "uno"]);
});

test("taking GitHub away forgets the login, and keeps the copies there", async () => {
  await connected();
  const token = join(root, "home", "state", "backups.github-token");
  expect(existsSync(token)).toBe(true);
  const [place] = (await hub.view()).places;
  await hub.call("DELETE", `/api/backups/places/${place!.id}`);
  expect(existsSync(token)).toBe(false);
  expect(saved()["Clase/AGENTS.md"]).toBe("Hola, soy Clase");
});

test("the token goes to the password store, or to a file that only this user reads", async () => {
  const paths = agenthubPaths(join(root, "tokens"));
  const file = join(paths.state, "backups.github-token");
  await mkdir(paths.state, { recursive: true });
  await writeFile(file, "old");
  await chmod(file, 0o666);
  const none = tokenStore(paths, null);
  await none.write("secret");
  expect(await none.read()).toBe("secret");
  if (process.platform !== "win32") expect((await stat(file)).mode & 0o777).toBe(0o600);
  const kept = new Map<string, string>();
  const store = tokenStore(paths, {
    get: async ({ name }) => kept.get(name) ?? null,
    set: async ({ name, value }) => void kept.set(name, value),
    delete: async ({ name }) => kept.delete(name),
  });
  await store.write("better");
  expect(existsSync(file)).toBe(false);
  expect(await store.read()).toBe("better");
  await store.remove();
  expect(await store.read()).toBeNull();
  const broken = async (): Promise<never> => Promise.reject(new Error("no keyring"));
  const noKeyring = tokenStore(paths, { get: broken, set: broken, delete: broken });
  await noKeyring.write("file");
  expect(await noKeyring.read()).toBe("file");
});

test("the words of a commit are in the language of the computer", () => {
  expect(commitMessage({ AGENTHUB_LANG: "es" })("Clase", 3)).toBe("Clase: 3 archivos guardados");
  expect(commitMessage({ AGENTHUB_LANG: "ca" })("Clase", 1)).toBe("Clase: 1 fitxer desat");
  expect(commitMessage({ AGENTHUB_LANG: "en" })("Clase", 0)).toBe("Clase: details saved");
});

const photos = (count: number): Record<string, string> =>
  Object.fromEntries(
    Array.from({ length: count }, (_, index) => [`fotos/${String(index)}.png`, `\0${String(index)}`]),
  );

test("many photos arrive although GitHub makes the copy wait, and none goes up twice", async () => {
  const usual = github.fetch;
  let left = 25;
  github.fetch = (url, init) => {
    if (init.method === "POST" && url.endsWith("/git/blobs")) {
      if (left === 0) {
        left = 25;
        return Promise.resolve(Response.json({}, { status: 403, headers: { "retry-after": "0.05" } }));
      }
      left -= 1;
    }
    return usual(url, init);
  };
  await hub.addAgent("Clase", photos(100));
  await connect();
  await hub.until(safe);
  expect(Object.keys(saved()).filter((path) => path.startsWith("Clase/fotos/"))).toHaveLength(100);
  expect(github.calls.filter((call) => call === "POST /git/blobs")).toHaveLength(100);
}, 30_000);

test("a restore from GitHub waits and goes on, and says when there is no internet", async () => {
  const agent = await hub.addAgent("Clase", photos(30));
  await connect();
  await hub.until(safe);
  const usual = github.fetch;
  let reads = 0;
  github.fetch = (url, init) => {
    if (!url.includes("/git/blobs/")) return usual(url, init);
    reads += 1;
    if (reads === 5) return Promise.reject(new Error("a hole in the connection"));
    if (reads === 9) return Promise.resolve(Response.json({}, { status: 429 }));
    return usual(url, init);
  };
  const folder = await restoreFromGitHub(null);
  expect(await read(folder)).toEqual(await read(agent.folder));
  // The restored agent goes to GitHub too, and that makes the known list old.
  await hub.until((view) => view.agents.length === 2 && safe(view));
  // The list of agents is known before the connection goes.
  await hub.call("POST", "/api/backups/restore/find", { kind: "github" });
  github.fetch = (url, init) =>
    url.includes("/git/blobs/") ? Promise.reject(new Error("no network")) : usual(url, init);
  while (!hub.app.services.activity.isIdle()) await Bun.sleep(5);
  const begun = await hub.call("POST", "/api/backups/restore", {
    source: { kind: "github" },
    key: "Clase",
    day: null,
    to: { kind: "over", agentId: agent.id },
  });
  expect(begun.status).toBe(200);
  const ended = async (): Promise<RestoreStatus> =>
    RestoreStatus.parse(await (await hub.call("GET", "/api/backups/restore")).json());
  while ((await ended()).state === "running") await Bun.sleep(10);
  expect(await ended()).toMatchObject({ state: "failed", problem: "no-internet" });
  expect(Object.keys(await read(agent.folder))).toHaveLength(30);
}, 30_000);

test("a restore from GitHub over an agent keeps the files that never went there", async () => {
  const agent = await connected();
  await put(agent.folder, { ".env": "KEY=1", "extra.md": "x" });
  await hub.until((view) => safe(view) && "Clase/extra.md" in saved());
  const body = {
    source: { kind: "github" },
    key: "Clase",
    day: null,
    to: { kind: "over", agentId: agent.id },
  };
  await hub.call("POST", "/api/backups/restore", body);
  await hub.until(async () => {
    const answer = await hub.call("GET", "/api/backups/restore");
    return RestoreStatus.parse(await answer.json()).state === "done";
  });
  expect(await read(agent.folder)).toMatchObject({ ".env": "KEY=1", "extra.md": "x", ...files });
});

test("a busy day does not hide the days before it", async () => {
  const agent = await hub.addAgent("Clase", files);
  github.now = () => new Date(Date.now() - 3 * 24 * 60 * 60_000);
  await connect();
  await hub.until(safe);
  github.now = () => new Date();
  const repo = github.repositories.get(repository)!;
  const send = async (path: string, body: object, method = "POST"): Promise<string> => {
    const init = { method, headers: { authorization: `Bearer ${fakeToken}` }, body: JSON.stringify(body) };
    const url = `https://api.github.com/repos/ana/${repository}${path}`;
    return ((await (await github.fetch(url, init)).json()) as { sha: string }).sha;
  };
  for (let count = 0; count < 105; count += 1) {
    const entry = { path: "Clase/a.md", mode: "100644", type: "blob", content: String(count) };
    const tree = await send("/git/trees", { base_tree: repo.commits.get(repo.head)!.tree, tree: [entry] });
    const sha = await send("/git/commits", { message: "Clase", tree, parents: [repo.head] });
    await send("/git/refs/heads/main", { sha }, "PATCH");
  }
  const answer = await hub.call("POST", "/api/backups/restore/find", { kind: "github" });
  const [found] = FoundBackup.parse(await answer.json()).agents;
  expect(found?.agentId).toBe(agent.id);
  expect(found?.days).toHaveLength(2);
}, 30_000);

test("an empty private repository gets its first commit, and is used", async () => {
  github.repositories.set(repository, { name: repository, private: true, head: "", commits: new Map() });
  await connected();
  expect(saved()["Clase/AGENTS.md"]).toBe("Hola, soy Clase");
});

test("a folder that becomes a file, and a file that becomes a folder, both arrive", async () => {
  const agent = await hub.addAgent("Clase", { "notas/a.md": "a", lista: "l", "AGENTS.md": "x" });
  await connect();
  await hub.until(safe);
  await rm(join(agent.folder, "notas"), { recursive: true });
  await rm(join(agent.folder, "lista"));
  await put(agent.folder, { notas: "file", "lista/b.md": "b" });
  await hub.until((view) => safe(view) && "Clase/lista/b.md" in saved() && saved()["Clase/notas"] === "file");
  const names = Object.keys(saved()).filter((path) => path.startsWith("Clase/"));
  expect(names.sort()).toEqual(["Clase/AGENTS.md", "Clase/lista/b.md", "Clase/notas"]);
});

test("signing in again clears the question at once, also with no agent to copy", async () => {
  const agent = await connected();
  github.broken = () => Response.json({}, { status: 401 });
  await hub.call("POST", "/api/backups/now", {});
  await hub.until((view) => view.places[0]?.problem === "signed-out");
  await hub.call("PATCH", `/api/agents/${agent.id}`, { backup: false });
  github.broken = null;
  const view = await connect();
  expect(view.places[0]?.problem).toBeNull();
});
