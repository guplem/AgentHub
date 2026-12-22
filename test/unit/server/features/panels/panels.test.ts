import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import { Agent } from "../../../../../src/shared/agents.ts";
import { readEvent } from "../../../../../src/shared/events.ts";
import { PanelAddress, panelsChanged } from "../../../../../src/shared/panels.ts";

let home = "";
let folder = "";
let app: RunningApp;
let agent: Agent;

const post = (path: string, body: unknown, headers: Record<string, string> = {}): Promise<Response> =>
  fetch(`${app.url}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
const open = async (theme = "light"): Promise<PanelAddress> =>
  PanelAddress.parse(await (await post(`/api/agents/${agent.id}/panel`, { theme })).json());
const add = async (path: string): Promise<Agent> =>
  Agent.parse(await (await post("/api/agents/add", { folder: path })).json());

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-panels-"));
  folder = join(home, "disk", "Gym");
  await mkdir(join(folder, "memory", ".private"), { recursive: true });
  await mkdir(join(folder, ".git"));
  await mkdir(join(home, "disk", "Outside"));
  await mkdir(join(home, "disk", "Plain"));
  await writeFile(join(folder, "index.html"), "<!doctype html><h1>Hola, què tal</h1>");
  await writeFile(join(folder, "memory", "progress.json"), '{"week":12}');
  await writeFile(join(folder, "memory", "más datos.json"), "{}");
  await writeFile(join(folder, "memory", ".private", "x.json"), "hidden");
  await writeFile(join(folder, ".env"), "KEY=hidden");
  await writeFile(join(folder, ".git", "config"), "hidden");
  await writeFile(join(home, "disk", "Outside", "secret.txt"), "outside");
  await symlink(join(home, "disk", "Outside"), join(folder, "outside-link"), "junction");
  await symlink(join(folder, ".git"), join(folder, "git-link"), "junction");
  app = await startApp({ env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0", AGENTHUB_ENGINE: "fake" } });
  agent = await add(folder);
});
afterAll(async () => {
  await app.stop();
  await rm(home, { recursive: true, force: true });
});

test("a panel opens under a random address, sandboxed, with no way out", async () => {
  const panel = await open();
  expect(panel.token.length).toBeGreaterThan(40);
  const page = await fetch(app.url + panel.path);
  expect(page.status).toBe(200);
  expect(page.headers.get("content-type")).toBe("text/html; charset=utf-8");
  expect(await page.text()).toBe(
    `<!doctype html><script src="${panel.path}agent-hub/panel.js"></script><h1>Hola, què tal</h1>`,
  );
  const policy = page.headers.get("content-security-policy") ?? "";
  // Browsers do not know this rule, and say so in the console at each load. The script takes WebRTC away.
  expect(policy).not.toContain("webrtc");
  const rules = new Map(policy.split("; ").map((rule) => [rule.split(" ")[0], rule.split(" ").slice(1)]));
  expect(rules.get("sandbox")).toEqual(["allow-scripts"]);
  expect(rules.get("default-src")).toEqual(["'none'"]);
  expect(rules.get("frame-src")).toEqual(["'none'"]);
  expect(rules.get("form-action")).toEqual(["'none'"]);
  // Every address that the panel may reach lies under its own token.
  const host = new URL(app.url).host;
  const own = ["http", "https"].map((scheme) => `${scheme}://${host}${panel.path}`);
  expect(rules.get("connect-src")).toEqual(own);
  for (const [name, sources] of rules)
    for (const source of sources.filter((each) => each.includes("//")))
      expect(name === "frame-ancestors" ? own.map((each) => new URL(each).origin) : own).toContain(source);
  expect(page.headers.get("referrer-policy")).toBe("no-referrer");
});

test("a sandboxed page, whose origin is null, reads the agent's files, and only reads", async () => {
  const { path } = await open();
  const headers = { origin: "null" };
  const data = await fetch(`${app.url}${path}memory/progress.json`, { headers });
  expect(await data.json()).toEqual({ week: 12 });
  expect(data.headers.get("access-control-allow-origin")).toBe("null");
  expect((await fetch(`${app.url}${path}memory/m%C3%A1s%20datos.json`, { headers })).status).toBe(200);
  for (const method of ["POST", "PUT", "DELETE", "OPTIONS"])
    expect((await fetch(`${app.url}${path}memory/progress.json`, { method, headers })).status).toBe(405);
  // The same origin opens nothing else, and another site opens no panel.
  expect((await fetch(`${app.url}/api/agents`, { headers })).status).toBe(403);
  const other = await fetch(`${app.url}${path}`, { headers: { origin: "https://evil.example" } });
  expect(other.status).toBe(403);
  expect((await fetch(`${app.url}${path}`, { headers: { host: "evil.example" } })).status).toBe(403);
});

test.each([
  "../Outside/secret.txt",
  "%2e%2e/Outside/secret.txt",
  "..%2fOutside%2fsecret.txt",
  "memory%2f..%2f..%2fOutside%2fsecret.txt",
  "..%5cOutside%5csecret.txt",
  "%2fetc%2fhostname",
  "/etc/hostname",
  "C:%5cWindows%5cwin.ini",
  "outside-link/secret.txt",
  ".env",
  "%2eenv",
  ".git/config",
  "git-link/config",
  "memory/.private/x.json",
  "memory",
  "memory/",
  "none.json",
  "%00",
  "%zz",
  "agent-hub/none.css",
  "agent-hub/__proto__",
])("refuses %p with the same answer", async (name) => {
  const { path } = await open();
  // A plain socket: `fetch` would tidy the dots away.
  const { hostname, port } = new URL(app.url);
  const text = await new Promise<string>((resolve, reject) => {
    let got = "";
    void Bun.connect({
      hostname,
      port: Number(port),
      socket: {
        open: (socket) => {
          socket.write(
            `GET ${path}${name} HTTP/1.1\r\nHost: ${hostname}:${port}\r\nConnection: close\r\n\r\n`,
          );
        },
        data: (_socket, chunk) => {
          got += chunk.toString();
        },
        close: () => {
          resolve(got);
        },
        error: (_socket, error) => {
          reject(error);
        },
      },
    });
  });
  expect(text).toMatch(/^HTTP\/1\.1 40[04]/);
  expect(text).not.toContain("hidden");
  expect(text).not.toContain("outside");
  expect(text).not.toContain(home);
});

test("only a web page runs code: a picture that opens in the frame runs none", async () => {
  await writeFile(join(folder, "drawing.svg"), "<svg xmlns='http://www.w3.org/2000/svg'><script/></svg>");
  const { path } = await open();
  for (const name of ["drawing.svg", "memory/progress.json", "agent-hub/theme.css", "none.html"])
    expect((await fetch(`${app.url}${path}${name}`)).headers.get("content-security-policy")).toBe(
      "default-src 'none'; sandbox",
    );
});

test("the panel of a device that the person removed ends at once", async () => {
  let removed = false;
  const undo = app.services.checkAccess(() => ({ allowed: true, revoked: () => removed }));
  const { path } = await open();
  expect((await fetch(app.url + path)).status).toBe(200);
  removed = true;
  expect((await fetch(app.url + path)).status).toBe(404);
  undo();
});

test("the theme follows the mode and the agent's colour", async () => {
  const { path } = await open("dark");
  await fetch(`${app.url}/api/agents/${agent.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ color: "green" }),
  });
  const css = await fetch(`${app.url}${path}agent-hub/theme.css`);
  expect(css.headers.get("content-type")).toStartWith("text/css");
  const text = await css.text();
  expect(text).toContain("color-scheme: dark");
  expect(text).toContain("--agent-ink: var(--agent-green-ink)");
  expect(text).toContain("--bg: #111816");
  const light = await (await fetch(`${app.url}${(await open()).path}agent-hub/theme.css`)).text();
  expect(light).not.toContain("color-scheme: dark");
  const font = await fetch(`${app.url}${path}agent-hub/nunito.woff2`);
  expect(font.headers.get("content-type")).toBe("font/woff2");
  expect((await font.arrayBuffer()).byteLength).toBeGreaterThan(10_000);
});

test("the sizes follow the page around the panel, and are large when it does not tell", async () => {
  const css = async (body: object): Promise<string> => {
    const { path } = PanelAddress.parse(await (await post(`/api/agents/${agent.id}/panel`, body)).json());
    return await (await fetch(`${app.url}${path}agent-hub/theme.css`)).text();
  };
  // The last value of the one block with the tokens wins.
  const height = (text: string): string | undefined => {
    const block = text.slice(text.indexOf(":root {") + 7, text.indexOf("}"));
    expect(block).not.toContain("{");
    return [...block.matchAll(/--control-height: (\w+)/g)].at(-1)?.[1];
  };
  expect(height(await css({ theme: "light", scale: "compact" }))).toBe("36px");
  expect(height(await css({ theme: "light", scale: "large" }))).toBe("48px");
  expect(height(await css({ theme: "light" }))).toBe("48px");
});

test("an address ends when it is closed, and when the agent leaves the list", async () => {
  const panel = await open();
  expect((await post("/api/panels/renew", { token: panel.token })).status).toBe(204);
  await post("/api/panels/close", { token: panel.token });
  expect((await fetch(app.url + panel.path)).status).toBe(404);
  expect((await post("/api/panels/renew", { token: panel.token })).status).toBe(404);
  const extra = join(home, "disk", "Extra");
  await mkdir(extra);
  await writeFile(join(extra, "index.html"), "hi");
  const { id } = await add(extra);
  const address = PanelAddress.parse(
    await (await post(`/api/agents/${id}/panel`, { theme: "light" })).json(),
  );
  await fetch(`${app.url}/api/agents/${id}`, { method: "DELETE" });
  expect((await fetch(app.url + address.path)).status).toBe(404);
});

test("a folder with no index.html has no panel", async () => {
  const { id } = await add(join(home, "disk", "Plain"));
  const answer = await post(`/api/agents/${id}/panel`, { theme: "light" });
  expect(answer.status).toBe(404);
  expect(await answer.json()).toEqual({ error: "no-panel" });
});

test("a change of a file that the panel read is told once, also a file that was missing", async () => {
  const { path } = await open();
  await fetch(app.url + path);
  await fetch(`${app.url}${path}memory/later.json`);
  const heard: string[] = [];
  const undo = app.services.bus.subscribe((envelope) => {
    const change = readEvent(panelsChanged, envelope);
    if (change !== null) heard.push(change.agentId);
  });
  const hears = async (count: number): Promise<void> => {
    for (let wait = 0; wait < 200 && heard.length < count; wait += 1) await Bun.sleep(50);
    expect(heard).toEqual(Array.from({ length: count }, () => agent.id));
  };
  await writeFile(join(folder, "memory", "later.json"), "[1]");
  await hears(1);
  await writeFile(join(folder, "index.html"), "<!doctype html><h1>New</h1>");
  await hears(2);
  // A file that the panel never read does not count.
  await writeFile(join(folder, "memory", "other.json"), "[]");
  await Bun.sleep(2_500);
  await hears(2);
  undo();
}, 20_000);
