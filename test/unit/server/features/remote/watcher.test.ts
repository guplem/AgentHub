import { expect, test } from "bun:test";
import { fakeTailscale } from "../../../../../src/server/features/remote/tailscale-fake.ts";
import { RemoteWatcher } from "../../../../../src/server/features/remote/watcher.ts";
import type { RemoteStatus } from "../../../../../src/shared/remote.ts";

function setup(): {
  watcher: RemoteWatcher;
  fake: ReturnType<typeof fakeTailscale>;
  hosts: string[];
  changes: RemoteStatus[];
} {
  const fake = fakeTailscale();
  const hosts: string[] = [];
  const changes: RemoteStatus[] = [];
  const watcher = new RemoteWatcher({
    client: fake,
    port: 7460,
    allowHost: (host) => {
      hosts.push(host);
      return () => {
        hosts.splice(hosts.indexOf(host), 1);
      };
    },
    onChange: (status) => void changes.push(status),
  });
  return { watcher, fake, hosts, changes };
}

test("each Tailscale stage is one step, and ready gives the address", async () => {
  const { watcher, fake, hosts } = setup();
  const steps: string[] = [];
  for (let index = 0; index < 5; index += 1) {
    steps.push((await watcher.refresh()).step);
    fake.advance();
  }
  expect(steps).toEqual(["install", "start", "sign_in", "https", "ready"]);
  expect(watcher.status()).toMatchObject({
    address: "https://home-pc.tail1234.ts.net:7460",
    localAddress: "http://localhost:7460",
    account: "person@example.com",
  });
  expect(hosts).toEqual(["home-pc.tail1234.ts.net:7460"]);
});

test("the sign-in step carries Tailscale's link, and HTTPS its page", async () => {
  const { watcher, fake } = setup();
  fake.set("needs_login");
  expect((await watcher.refresh()).link).toBe("https://login.tailscale.com/a/example");
  fake.set("no_https");
  expect((await watcher.refresh()).link).toBe("https://login.tailscale.com/admin/dns");
});

test("the name is allowed only while the app is published, and never after stop", async () => {
  const { watcher, fake, hosts } = setup();
  fake.set("ready");
  await watcher.refresh();
  expect(hosts).toHaveLength(1);
  fake.set("stopped");
  expect((await watcher.refresh()).step).toBe("start");
  expect(hosts).toEqual([]);
  fake.set("refused");
  expect(await watcher.refresh()).toMatchObject({ step: "failed", hint: "operator" });
  expect(hosts).toEqual([]);
  fake.set("ready");
  const reading = watcher.refresh();
  watcher.stop();
  await reading;
  expect(hosts).toEqual([]);
});

test("a failed publish says what Tailscale said", async () => {
  const { watcher, fake } = setup();
  fake.set("ready");
  fake.serve = () => Promise.resolve({ ok: false, link: null, problem: "serve config denied", hint: null });
  expect(await watcher.refresh()).toMatchObject({ step: "failed", problem: "serve config denied" });
});

test("a change is told once, and a sign-in asks Tailscale for a link", async () => {
  const { watcher, fake, changes } = setup();
  await watcher.refresh();
  await watcher.refresh();
  expect(changes.map((change) => change.step)).toEqual(["install"]);
  fake.set("needs_login");
  const after = await watcher.signIn();
  expect(after).toMatchObject({
    step: "sign_in",
    busy: false,
    link: "https://login.tailscale.com/a/example",
  });
});

test("an address that worked before and stays away is broken, until it works or the person gives it up", async () => {
  const fake = fakeTailscale("ready");
  let now = 0;
  const saved: { wasReady: boolean; port: number | null }[] = [];
  const make = (wasReady: boolean): RemoteWatcher =>
    new RemoteWatcher({
      client: fake,
      port: 7460,
      allowHost: () => () => undefined,
      onChange: () => undefined,
      memory: { wasReady, port: null, save: (value) => void saved.push(value) },
      now: () => now,
      awayMs: 1000,
    });
  const watcher = make(false);
  expect((await watcher.refresh()).broken).toBe(false);
  expect(saved.at(-1)).toEqual({ wasReady: true, port: 7460 });
  fake.set("stopped");
  expect((await watcher.refresh()).broken).toBe(false);
  now = 1000;
  expect((await watcher.refresh()).broken).toBe(true);
  fake.set("ready");
  expect((await watcher.refresh()).broken).toBe(false);

  // After a restart it still knows that it worked.
  fake.set("stopped");
  const next = make(true);
  await next.refresh();
  now = 2000;
  expect((await next.refresh()).broken).toBe(true);
  expect(next.forget().broken).toBe(false);
  now = 9000;
  expect((await next.refresh()).broken).toBe(false);
  expect(saved.at(-1)?.wasReady).toBe(false);
});

test("a setup that never worked is not broken", async () => {
  const { watcher } = setup();
  expect((await watcher.refresh()).broken).toBe(false);
});

test("a refused sign-in keeps its help while the page asks again, until a new try", async () => {
  const { fake } = setup();
  let refused = true;
  const watcher = new RemoteWatcher({
    client: {
      ...fake,
      signIn: () =>
        Promise.resolve(
          refused
            ? { link: null, problem: "Access denied", hint: "operator" as const }
            : { link: "https://login.tailscale.com/a/new", problem: null, hint: null },
        ),
    },
    port: 7460,
    allowHost: () => () => undefined,
    onChange: () => undefined,
  });
  fake.set("needs_login");
  expect(await watcher.signIn()).toMatchObject({ step: "sign_in", hint: "operator" });
  expect(await watcher.refresh()).toMatchObject({ hint: "operator", problem: "Access denied" });
  refused = false;
  expect(await watcher.signIn()).toMatchObject({ hint: null, problem: null });
  refused = true;
  await watcher.signIn();
  fake.set("no_https");
  expect(await watcher.refresh()).toMatchObject({ step: "https", hint: null });
});

test("a sign-in page that comes late takes the failure away, and a missing permission stays", async () => {
  const { fake } = setup();
  let hint: "operator" | null = null;
  let link: string | null = null;
  const watcher = new RemoteWatcher({
    client: {
      ...fake,
      read: () => Promise.resolve({ kind: "needs_login", loginUrl: link }),
      signIn: () => Promise.resolve({ link: null, problem: "timeout", hint }),
    },
    port: 7460,
    allowHost: () => () => undefined,
    onChange: () => undefined,
  });
  expect(await watcher.signIn()).toMatchObject({ problem: "timeout", link: null });
  link = "https://login.tailscale.com/a/1";
  expect(await watcher.refresh()).toMatchObject({ problem: null, link });
  hint = "operator";
  await watcher.signIn();
  expect(await watcher.refresh()).toMatchObject({ hint: "operator" });
});

test("another port takes the address of the last one away, once", async () => {
  const fake = fakeTailscale("ready");
  const calls: string[] = [];
  let kept: { wasReady: boolean; port: number | null } = { wasReady: false, port: null };
  const start = (port: number): RemoteWatcher =>
    new RemoteWatcher({
      client: {
        ...fake,
        serve: (served) => (calls.push(`on ${String(served)}`), fake.serve(served)),
        unserve: (served) => (calls.push(`off ${String(served)}`), Promise.resolve()),
      },
      port,
      allowHost: () => () => undefined,
      onChange: () => undefined,
      memory: { ...kept, save: (value) => (kept = value) },
    });
  for (const port of [7460, 7460, 7461, 7461]) await start(port).refresh();
  expect(calls).toEqual(["on 7460", "on 7460", "on 7461", "off 7460", "on 7461"]);
  expect(kept).toEqual({ wasReady: true, port: 7461 });
});

test("a look that ends after the stop publishes nothing", async () => {
  const { watcher, fake, hosts } = setup();
  fake.set("ready");
  const slow = Promise.withResolvers<null>();
  const read = fake.read.bind(fake);
  fake.read = () => slow.promise.then(read);
  let published = 0;
  fake.serve = () => {
    published += 1;
    return Promise.resolve({ ok: true, link: null, problem: null, hint: null });
  };
  const looking = watcher.refresh();
  watcher.stop();
  slow.resolve(null);
  await looking;
  expect(published).toBe(0);
  expect(hosts).toEqual([]);
});
