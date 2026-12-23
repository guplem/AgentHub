import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../src/server/app.ts";
import { firstPage } from "../../../../src/server/cli/first-page.ts";
import { agentsOf, agentsOfOthers } from "../../../../src/server/features/agents/index.ts";
import { defaultEngine } from "../../../../src/server/features/engines/index.ts";
import { ProfileHost } from "../../../../src/server/profiles/host.ts";
import { nextFreePort } from "../../../../src/server/platform/port.ts";
import { isPortOpen } from "../../../../src/server/profiles/store.ts";
import type { Services } from "../../../../src/server/services.ts";
import { directId } from "../../../../src/shared/agents.ts";
import { ChatSnapshot } from "../../../../src/shared/chats.ts";
import { Profile, ProfileAccess } from "../../../../src/shared/profiles.ts";
import { PairingStarted, RemoteStatus } from "../../../../src/shared/remote.ts";

let home = "";
// A real number, because Tailscale publishes it.
let port = 0;
let app: RunningApp;
const env = (): Record<string, string> => ({
  AGENTHUB_HOME: home,
  AGENTHUB_PORT: String(port),
  AGENTHUB_ENGINE: "fake",
  AGENTHUB_TAILSCALE: "fake",
  AGENTHUB_GITHUB: "fake",
});

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-profiles-"));
  port = nextFreePort(20_000 + Math.floor(Math.random() * 20_000)) ?? 0;
  app = await startApp({ env: env() });
});
afterEach(async () => {
  await app.stop();
  await rm(home, { recursive: true, force: true });
});

const at = (port: number): string => `http://127.0.0.1:${String(port)}`;
const call = (port: number, method: string, path: string, body?: unknown, headers = {}): Promise<Response> =>
  fetch(`${at(port)}${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }),
  });
const cookieOf = (response: Response): string =>
  (response.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

async function create(name: string, more: object = {}): Promise<Profile> {
  const response = await call(app.port, "POST", "/api/profiles", { name, ...more });
  expect(response.status).toBe(200);
  return Profile.parse(await response.json());
}
function openOnes(): Services[] {
  const { profiles } = app.services;
  if (!(profiles instanceof ProfileHost)) throw new Error("no host");
  return profiles.open();
}
const servicesOf = (id: string): Services => {
  const found = openOnes().find((each) => each.profile.id === id);
  if (found === undefined) throw new Error("not open");
  return found;
};
const access = async (port: number, headers = {}): Promise<ProfileAccess> =>
  ProfileAccess.parse(await (await call(port, "GET", "/api/profiles/access", undefined, headers)).json());
async function until(check: () => boolean | Promise<boolean>): Promise<void> {
  for (let tries = 0; tries < 200; tries += 1) {
    if (await check()) return;
    await Bun.sleep(25);
  }
  throw new Error("it never happened");
}

test("alone, nothing shows and nothing asks", async () => {
  const { locked, view } = await access(app.port);
  expect({ locked, several: view.several, others: view.others }).toEqual({
    locked: false,
    several: false,
    others: [],
  });
  expect(firstPage({ env: env() }, 7460)).toBe("http://127.0.0.1:7460");
});

test("a profile has an address, agents and a folder of its own", async () => {
  const ana = await create("Ana", { mine: "Luis" });
  expect(ana.open).toBe(true);
  expect(ana.port).not.toBe(app.port);
  await agentsOf(app.services).create({
    parent: join(home, "a"),
    name: "Recipes",
    color: "blue",
    purpose: "",
    language: "en",
  } as never);
  expect(await (await call(app.port, "GET", "/api/agents")).json()).toHaveLength(1);
  expect(await (await call(ana.port, "GET", "/api/agents")).json()).toHaveLength(0);
  const { parent } = await agentsOf(servicesOf(ana.id)).defaults();
  expect(parent).toEndWith("Agents - Ana");
  expect((await agentsOfOthers(servicesOf(ana.id))).map((agent) => agent.name)).toEqual(["Recipes"]);
  expect(firstPage({ env: env() }, 7460)).toEndWith("/who");
  // A change of the address of Agent Hub never takes the one of Ana, also while nothing runs.
  expect(isPortOpen(app.services.paths)(ana.port)).toBe(false);
});

test("what a person allows in a chat with no agent counts only in their profile", async () => {
  const ana = await create("Ana", { mine: "Luis" });
  const ask = async (to: number): Promise<{ id: string; card: string }> => {
    const id = crypto.randomUUID();
    const message = { id: crypto.randomUUID(), text: "approval", newChatFor: directId };
    await call(to, "POST", `/api/chats/${id}/messages`, message);
    let card = "";
    await until(async () => {
      const { chat } = ChatSnapshot.parse(await (await call(to, "GET", `/api/chats/${id}`)).json());
      const found = chat.turns[0]?.blocks.find((block) => block.t === "approval");
      card = found?.id ?? "";
      return card !== "";
    });
    return { id, card };
  };
  const kinds = async (to: number): Promise<unknown> =>
    (await call(to, "GET", "/api/chat-permissions")).json();
  const { id, card } = await ask(ana.port);
  await call(ana.port, "POST", `/api/chats/${id}/asks/${card}`, { answer: "allow", remember: true });
  await until(async () => JSON.stringify(await kinds(ana.port)) !== '{"kinds":[]}');
  expect(await kinds(app.port)).toEqual({ kinds: [] });
  // The other person still gets the question.
  await ask(app.port);
  await call(ana.port, "DELETE", "/api/chat-permissions");
  expect(await kinds(ana.port)).toEqual({ kinds: [] });
});

test("the AI is the same for everybody, and each page hears of a change", async () => {
  const ana = await create("Ana", { mine: "Luis" });
  const heard: string[] = [];
  servicesOf(ana.id).bus.subscribe(({ type }) => heard.push(type));
  await call(app.port, "PUT", "/api/engines/default", { engine: "codex" });
  expect(await defaultEngine(servicesOf(ana.id))).toBe("codex");
  expect(heard).toEqual(["engines.default"]);
  // And the other way round.
  await call(ana.port, "PUT", "/api/engines/default", { engine: "pi" });
  expect(await defaultEngine(app.services)).toBe("pi");
});

test("the setup of a new person starts after what is ready already", async () => {
  await call(app.port, "PUT", "/api/engines/default", { engine: "codex" });
  const ana = await create("Ana", { mine: "Luis" });
  const setup = (await (await call(ana.port, "GET", "/api/setup")).json()) as {
    finished: boolean;
    welcomed: boolean;
    part: string;
    parts: Record<string, string>;
  };
  expect(setup).toMatchObject({ finished: false, welcomed: false, part: "backups" });
  expect(setup.parts).toMatchObject({ ai: "done", computer: "done", phone: "todo" });
});

test("a profile opens again at the same address after a restart, with its data", async () => {
  const ana = await create("Ana", { mine: "Luis" });
  await call(ana.port, "POST", "/api/setup", { do: "begin" });
  await app.stop();
  app = await startApp({ env: env() });
  const { view } = await access(app.port);
  expect(view.current.name).toBe("Luis");
  expect(view.others).toEqual([ana]);
  expect(await (await call(ana.port, "GET", "/api/setup")).json()).toMatchObject({ welcomed: true });
});

test("a taken address stops only that profile, and another address brings it back", async () => {
  const ana = await create("Ana", { mine: "Luis" });
  await app.stop();
  const thief = Bun.serve({ hostname: "127.0.0.1", port: ana.port, fetch: () => new Response("") });
  try {
    app = await startApp({ env: env() });
    expect((await access(app.port)).view.others?.[0]?.open).toBe(false);
    const moved = Profile.parse(
      await (await call(app.port, "POST", `/api/profiles/${ana.id}/address`)).json(),
    );
    expect(moved.open).toBe(true);
    expect(moved.port).not.toBe(ana.port);
  } finally {
    await thief.stop(true);
  }
});

test("a password closes the profile on the computer, and only that profile", async () => {
  const response = await call(app.port, "POST", "/api/profiles", {
    name: "Ana",
    mine: "Luis",
    password: "girasol",
  });
  const ana = Profile.parse(await response.json());
  const mine = { cookie: cookieOf(response) };
  // Who chose it goes on with no question.
  expect((await call(app.port, "GET", "/api/agents", undefined, mine)).status).toBe(200);
  const refused = await call(app.port, "GET", "/api/agents");
  expect(refused.status).toBe(401);
  expect(await refused.json()).toMatchObject({ code: "profile_locked" });
  expect((await call(ana.port, "GET", "/api/agents")).status).toBe(200);
  // The cookie of one profile opens no other one.
  await call(ana.port, "PUT", "/api/profiles/current/password", { password: "1234" });
  expect((await call(ana.port, "GET", "/api/agents", undefined, mine)).status).toBe(401);

  expect((await access(app.port)).locked).toBe(true);
  expect((await call(app.port, "POST", "/api/profiles/unlock", { password: "rosa" })).status).toBe(422);
  const opened = await call(app.port, "POST", "/api/profiles/unlock", { password: "girasol" });
  const cookie = { cookie: cookieOf(opened) };
  expect((await call(app.port, "GET", "/api/agents", undefined, cookie)).status).toBe(200);
  await call(app.port, "POST", "/api/profiles/lock", {}, cookie);
  expect((await call(app.port, "GET", "/api/agents", undefined, cookie)).status).toBe(401);
  // The tray and the command line still see that Agent Hub runs.
  expect((await call(app.port, "GET", "/api/desktop/status")).status).toBe(200);
  expect(await Bun.file(app.services.paths.stateFile("profiles")).text()).not.toContain("girasol");
});

test("many wrong passwords must wait", async () => {
  await call(app.port, "PUT", "/api/profiles/current/password", { password: "girasol" });
  for (let tries = 0; tries < 5; tries += 1)
    await call(app.port, "POST", "/api/profiles/unlock", { password: "no" });
  expect((await call(app.port, "POST", "/api/profiles/unlock", { password: "girasol" })).status).toBe(429);
});

const tailnet = "home-pc.tail1234.ts.net";
const phone = (port: number, method: string, path: string, body?: unknown, cookie = ""): Promise<Response> =>
  call(port, method, path, body, {
    host: `${tailnet}:${String(port)}`,
    "x-forwarded-for": "100.64.0.2",
    "x-forwarded-proto": "https",
    ...(cookie === "" ? {} : { cookie }),
  });

async function pair(port: number, computer = {}): Promise<string> {
  const started = PairingStarted.parse(await (await phone(port, "POST", "/api/remote/pairing")).json());
  await call(port, "POST", "/api/remote/pairing/allow", { code: started.code }, computer);
  return cookieOf(
    await phone(port, "POST", `/api/remote/pairing/${started.id}/claim`, { secret: started.secret }),
  );
}

test("one Tailscale serves each profile at its own address, and a phone belongs to who allowed it", async () => {
  const ana = await create("Ana", { mine: "Luis" });
  await call(app.port, "POST", "/api/remote/fake", { stage: "ready" });
  await call(ana.port, "POST", "/api/remote/status/check");
  const status = RemoteStatus.parse(await (await call(ana.port, "GET", "/api/remote/status")).json());
  expect(status.address).toBe(`https://${tailnet}:${String(ana.port)}`);

  const forAna = await pair(ana.port);
  const forLuis = await pair(app.port);
  // One phone can hold both, because the cookies have different names.
  expect(forAna.split("=")[0]).not.toBe(forLuis.split("=")[0]);
  const both = `${forAna}; ${forLuis}`;
  expect((await phone(ana.port, "GET", "/api/agents", undefined, both)).status).toBe(200);
  expect((await phone(app.port, "GET", "/api/agents", undefined, both)).status).toBe(200);
  expect((await phone(app.port, "GET", "/api/agents", undefined, forAna)).status).toBe(401);
  expect(await (await phone(ana.port, "GET", "/api/remote/access")).json()).toMatchObject({ profile: "Ana" });

  // The phone needs no password, knows only its own profile, and can take a forgotten password away.
  await call(ana.port, "PUT", "/api/profiles/current/password", { password: "girasol" });
  const seen = ProfileAccess.parse(
    await (await phone(ana.port, "GET", "/api/profiles/access", undefined, forAna)).json(),
  );
  expect(seen).toMatchObject({ local: false, locked: false, view: { others: null, several: true } });
  expect((await phone(ana.port, "POST", "/api/profiles", { name: "Eva" }, forAna)).status).toBe(403);
  await phone(ana.port, "PUT", "/api/profiles/current/password", { password: null }, forAna);
  expect((await call(ana.port, "GET", "/api/agents")).status).toBe(200);
});

test("a removed profile goes with its data and its address; the first one stays", async () => {
  const ana = await create("Ana", { mine: "Luis" });
  const folder = servicesOf(ana.id).paths.home;
  await call(ana.port, "POST", "/api/setup", { do: "begin" });
  expect(existsSync(folder)).toBe(true);
  expect((await call(app.port, "DELETE", "/api/profiles/current")).status).toBe(409);
  const answer = Profile.parse(await (await call(ana.port, "DELETE", "/api/profiles/current")).json());
  expect(answer.port).toBe(app.port);
  await until(() => !existsSync(folder));
  expect(await fetch(at(ana.port)).catch(() => null)).toBeNull();
  expect((await access(app.port)).view.several).toBe(false);
});

test("two profiles never have the same name", async () => {
  expect((await call(app.port, "POST", "/api/profiles", { name: "Ana" })).status).toBe(400);
  await create("Ana", { mine: "Luis" });
  for (const name of ["ana", "Luis"])
    expect((await call(app.port, "POST", "/api/profiles", { name })).status).toBe(409);
  expect((await call(app.port, "PATCH", "/api/profiles/current", { name: "ANA" })).status).toBe(409);
  // A name of two people that gives the same folder still gives two folders.
  await create("Eva!");
  await create("Eva");
  const parents = await Promise.all(openOnes().map(async (each) => (await agentsOf(each).defaults()).parent));
  expect(new Set(parents).size).toBe(3);
});

async function socketTo(port: number, cookie = ""): Promise<{ readonly closed: Promise<number> }> {
  const socket = new WebSocket(`ws://127.0.0.1:${String(port)}/api/events`, {
    headers: cookie === "" ? {} : { cookie },
  } as never);
  const closed = Promise.withResolvers<number>();
  const ready = Promise.withResolvers<null>();
  socket.onmessage = () => {
    ready.resolve(null);
  };
  socket.onclose = (event) => {
    closed.resolve(event.code);
  };
  await ready.promise;
  return { closed: closed.promise };
}

test("a page that is open hears nothing more once its profile closes", async () => {
  // One opened before there was a password, and one after.
  const before = await socketTo(app.port);
  const chosen = await call(app.port, "PUT", "/api/profiles/current/password", { password: "girasol" });
  expect(await before.closed).toBe(4401);
  const cookie = cookieOf(chosen);
  const after = await socketTo(app.port, cookie);
  await call(app.port, "POST", "/api/profiles/lock", {}, { cookie });
  expect(await after.closed).toBe(4401);
});

test("many guesses at the same moment must wait too", async () => {
  await call(app.port, "PUT", "/api/profiles/current/password", { password: "girasol" });
  const guesses = Array.from({ length: 20 }, (_, index) =>
    call(app.port, "POST", "/api/profiles/unlock", { password: index === 19 ? "girasol" : "no" }),
  );
  const answers = (await Promise.all(guesses)).map((each) => each.status);
  expect(answers.filter((status) => status === 429).length).toBeGreaterThanOrEqual(15);
});

test("the daily copies of a removed profile stay, beside its agents", async () => {
  const ana = await create("Ana", { mine: "Luis" });
  const { paths, main } = servicesOf(ana.id);
  // The demo and the tests keep to an invented computer.
  await agentsOf(main).setDefaultParent(join(home, "Documents", "Agents"));
  const copies = join(paths.state, "daily", "Agent Hub Backup", "history", "Recipes");
  await mkdir(copies, { recursive: true });
  await writeFile(join(copies, "2026-12-20.zip"), "copy");
  await call(ana.port, "DELETE", "/api/profiles/current");
  await until(() => !existsSync(paths.home));
  const kept = join(home, "Documents", "Agents - Ana", "Agent Hub Backup", "history", "Recipes");
  expect(await readdir(kept)).toEqual(["2026-12-20.zip"]);
});

test("a broken list of profiles opens no locked profile, and hides nobody", async () => {
  await create("Ana", { mine: "Luis", password: "girasol" });
  await writeFile(app.services.paths.stateFile("profiles"), "{broken");
  expect(await access(app.port)).toMatchObject({ locked: true, view: { several: true } });
});

test("a profile that does not run keeps its agents to itself, and a locked page can give it an address", async () => {
  const ana = await create("Ana", { mine: "Luis", password: "girasol" });
  await agentsOf(servicesOf(ana.id)).create({
    parent: join(home, "b"),
    name: "Yoga",
    color: "blue",
    purpose: "",
    language: "en",
  } as never);
  await app.stop();
  const thief = Bun.serve({ hostname: "127.0.0.1", port: ana.port, fetch: () => new Response("") });
  try {
    app = await startApp({ env: env() });
    expect((await agentsOfOthers(app.services)).map((agent) => agent.name)).toEqual(["Yoga"]);
    expect((await call(app.port, "GET", "/api/agents")).status).toBe(401);
    expect((await call(app.port, "POST", `/api/profiles/${ana.id}/address`)).status).toBe(200);
  } finally {
    await thief.stop(true);
  }
});
