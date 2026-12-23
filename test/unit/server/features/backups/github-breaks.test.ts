// What a copy to GitHub leaves when it breaks off, and how the next one goes on.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { appendFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { FoundBackup, type BackupsView } from "../../../../../src/shared/backups.ts";
import type { FakeGitHub } from "../../../../../src/server/features/backups/github/fake.ts";
import { fakeOf } from "../../../../../src/server/features/backups/github/index.ts";
import { tempFolder } from "./disk.ts";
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
const safe = (view: BackupsView): boolean => view.state === "safe";
const headMessage = (): string => {
  const repo = github.repositories.get(repository)!;
  return repo.commits.get(repo.head)!.message;
};
const wait = (): Response =>
  Response.json({ message: "rate limit" }, { status: 429, headers: { "retry-after": "0.1" } });

async function connect(): Promise<void> {
  github.login = "approved";
  await hub.call("POST", "/api/backups/github/connect", {});
  await hub.until((view) => view.places.some((place) => place.kind === "github" && place.problem === null));
}

// Lets some saves through, then makes every other one wait until `go`.
function breakAfter(saves: number): { broke: Promise<void>; go: () => void } {
  const usual = github.fetch;
  const broke = Promise.withResolvers<undefined>();
  let left = saves;
  let broken = true;
  github.fetch = (url, init) => {
    if (broken && init.method === "PATCH") {
      left -= 1;
      if (left < 0) {
        broke.resolve(undefined);
        return Promise.resolve(wait());
      }
    }
    return usual(url, init);
  };
  return { broke: broke.promise.then(() => undefined), go: () => (broken = false) };
}

test("a repository that was deleted and made again gets every file", async () => {
  const agent = await hub.addAgent("Clase", { "AGENTS.md": "x" });
  await writeFile(join(agent.folder, "photo.bin"), Buffer.from([0, 1, 2, 3]));
  await connect();
  await hub.until(safe);
  github.repositories.delete(repository);
  // The real GitHub knows only the bytes that this repository got.
  const usual = github.fetch;
  const has = new Set<string>();
  github.fetch = async (url, init) => {
    if (init.method === "POST" && url.endsWith("/git/trees")) {
      const { tree } = JSON.parse(init.body as string) as { tree: { sha?: string | null }[] };
      if (tree.some(({ sha }) => typeof sha === "string" && !has.has(sha)))
        return Response.json({ message: "GitRPC::BadObjectState" }, { status: 422 });
    }
    const answer = await usual(url, init);
    if (init.method === "POST" && url.endsWith("/git/blobs"))
      has.add(((await answer.clone().json()) as { sha: string }).sha);
    return answer;
  };
  await hub.call("POST", "/api/backups/now", {});
  await hub.until((view) => view.places.some((place) => place.problem === "changed"));
  await connect();
  await hub.until(safe);
  expect(Object.keys(github.files(repository))).toContain("Clase/photo.bin");
});

test("a change of name that breaks off goes on in the same new folder", async () => {
  const names = Array.from({ length: 24 }, (_, index) => `t${String(index)}.txt`);
  const agent = await hub.addAgent(
    "Clase",
    Object.fromEntries(names.map((name) => [name, name + "a".repeat(200_000)])),
  );
  await connect();
  await hub.until(safe);
  const save = breakAfter(1);
  for (const name of names) await appendFile(join(agent.folder, name), "b");
  await hub.call("PATCH", `/api/agents/${agent.id}`, { name: "Aula" });
  await save.broke;
  // It went up with the first part, and must go again.
  await rm(join(agent.folder, "t0.txt"));
  save.go();
  await hub.until((view) => safe(view) && !("Clase/t0.txt" in github.files(repository)));
  expect(Object.keys(github.files(repository))).not.toContain("Aula/t0.txt");
  const folders = new Set(Object.keys(github.files(repository)).map((path) => path.split("/")[0]));
  expect(folders).toEqual(new Set([".agent-hub", "Aula", "README.md"]));
  const answer = await hub.call("POST", "/api/backups/restore/find", { kind: "github" });
  const { agents } = FoundBackup.parse(await answer.json());
  expect(agents.map(({ name }) => name)).toEqual(["Aula"]);
  expect(agents[0]?.copiedAt).not.toBeNull();
});

test("the closing save comes later when GitHub refuses it", async () => {
  const agent = await hub.addAgent("Clase", { "AGENTS.md": "x" });
  await connect();
  await hub.until(safe);
  const save = breakAfter(1);
  for (let index = 0; index < 40; index += 1)
    await writeFile(join(agent.folder, `${String(index)}.bin`), Buffer.from([0, index]));
  await save.broke;
  save.go();
  await hub.until((view) => safe(view) && !headMessage().endsWith("…"));
  const record = JSON.parse(github.files(repository)[".agent-hub/Clase.json"]!) as { changing?: boolean };
  expect(record.changing).toBeUndefined();
});
