import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm, symlink, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import { FileListing, fileUrl } from "../../../../../src/shared/agent-files.ts";
import { Agent } from "../../../../../src/shared/agents.ts";
import { makeJobSearchAgent } from "./fixture.ts";

let home = "";
let app: RunningApp;
let agent: Agent;

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-files-"));
  await mkdir(join(home, "disk", "Outside"), { recursive: true });
  await writeFile(join(home, "disk", "Outside", "secret.txt"), "outside");
  const folder = await makeJobSearchAgent(join(home, "disk"));
  await symlink(join(home, "disk", "Outside"), join(folder, "outside-link"), "junction");
  app = await startApp({ env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0", AGENTHUB_ENGINE: "fake" } });
  const response = await fetch(`${app.url}/api/agents/add`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ folder }),
  });
  agent = Agent.parse(await response.json());
});
afterAll(async () => {
  await app.stop();
  await rm(home, { recursive: true, force: true });
});

const list = async (path: string): Promise<Response> =>
  fetch(`${app.url}/api/agents/${agent.id}/files?${new URLSearchParams({ path }).toString()}`);

test("lists the top of the agent folder, folders first, without hidden names or links out", async () => {
  const listing = FileListing.parse(await (await list("")).json());
  expect(listing.path).toBe("");
  expect(listing.entries.map((entry) => [entry.name, entry.kind])).toEqual([
    ["data", "folder"],
    ["outputs", "folder"],
    ["CLAUDE.md", "file"],
  ]);
});

test("lists a folder with accents and spaces in its file names, each with its type", async () => {
  const listing = FileListing.parse(await (await list("outputs")).json());
  expect(listing.entries.map((entry) => [entry.path, entry.type])).toEqual([
    ["outputs/Carta de presentación.html", "html"],
    ["outputs/CV Alex Sample – diseñador.md", "markdown"],
    ["outputs/CV Alex Sample.pdf", "pdf"],
    ["outputs/Seguimiento ofertas.xlsx", "other"],
  ]);
});

test("gives a file inline, and as a download with its own name", async () => {
  const markdown = await fetch(`${app.url}${fileUrl(agent.id, "outputs/CV Alex Sample – diseñador.md")}`);
  expect(markdown.status).toBe(200);
  expect(markdown.headers.get("content-type")).toBe("text/plain; charset=utf-8");
  expect(markdown.headers.get("content-security-policy")).toBe("sandbox");
  expect(await markdown.text()).toContain("Alex Sample");
  const sheet = await fetch(`${app.url}${fileUrl(agent.id, "outputs/Seguimiento ofertas.xlsx", true)}`);
  expect(sheet.headers.get("content-disposition")).toBe(
    "attachment; filename*=UTF-8''Seguimiento%20ofertas.xlsx",
  );
  expect(new Uint8Array(await sheet.arrayBuffer()).slice(0, 2)).toEqual(new Uint8Array([0x50, 0x4b]));
  const page = await fetch(`${app.url}${fileUrl(agent.id, "outputs/Carta de presentación.html")}`);
  expect(page.headers.get("content-type")).toBe("text/plain; charset=utf-8");
  const pdf = await fetch(`${app.url}${fileUrl(agent.id, "outputs/CV Alex Sample.pdf")}`);
  expect(pdf.headers.get("content-type")).toStartWith("application/pdf");
  expect(pdf.headers.get("content-security-policy")).toBeNull();
});

test("reaches a skill in a hidden folder by its path", async () => {
  const command = await fetch(`${app.url}${fileUrl(agent.id, ".claude/commands/tailor cv.md")}`);
  expect(command.status).toBe(200);
});

test.each([
  "..",
  "../Outside/secret.txt",
  "outputs/../../Outside/secret.txt",
  "/etc/hostname",
  "/outputs",
  "//outputs",
  "C:\\Windows\\win.ini",
  "\\\\server\\share\\x",
  "outside-link/secret.txt",
  "outputs/none.md",
])("refuses %p with the same answer", async (path) => {
  for (const response of [await list(path), await fetch(`${app.url}${fileUrl(agent.id, path)}`)]) {
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "file-not-found" });
  }
});

test("an unknown agent has no files", async () => {
  const response = await fetch(`${app.url}/api/agents/nobody/files?path=`);
  expect(response.status).toBe(404);
});
