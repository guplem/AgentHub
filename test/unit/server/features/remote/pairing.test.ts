import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DevicePairing, StoredDevices } from "../../../../../src/server/features/remote/pairing.ts";
import { HttpError } from "../../../../../src/server/http/router.ts";
import { jsonStore } from "../../../../../src/server/state/store.ts";

let folder = "";
let clock = 0;
let source = 0;
const events: string[] = [];

const open = (): Promise<DevicePairing> =>
  DevicePairing.open({
    store: jsonStore(join(folder, "remote.devices.json"), StoredDevices, () => ({ devices: [] })),
    now: () => new Date(clock),
    onRequest: (request) => void events.push(`request ${request.label}`),
    onSettled: (_id, answer) => void events.push(`settled ${answer}`),
    onDevicesChanged: (count) => void events.push(`devices ${String(count)}`),
  });

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "agenthub-pairing-"));
  clock = Date.parse("2026-12-21T10:00:00Z");
  events.length = 0;
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

test("an allowed request gives the device a token once, and only hashes are stored", async () => {
  const pairing = await open();
  const started = pairing.start("iPhone, Safari", "100.64.0.2");
  expect(started.code).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
  expect(pairing.pending()).toEqual([
    { id: started.id, label: "iPhone, Safari", expiresAt: started.expiresAt },
  ]);
  expect((await pairing.claim(started.id, started.secret)).state).toBe("pending");
  expect(pairing.allowByCode("WRNG")).toBe(false);
  expect(pairing.allowByCode(` ${started.code.toLowerCase()} `)).toBe(true);
  const claimed = await pairing.claim(started.id, started.secret);
  expect(claimed.state).toBe("allowed");
  const token = claimed.token ?? "";
  expect(pairing.isValid(token)).toBe(true);
  expect((await pairing.claim(started.id, started.secret)).state).toBe("expired");
  const file = await readFile(join(folder, "remote.devices.json"), "utf8");
  expect(file).not.toContain(token);
  expect(file).not.toContain(started.secret);
  expect(file).toContain("iPhone, Safari");
  expect(events).toEqual(["request iPhone, Safari", "settled allow", "devices 1"]);
});

test("a wrong secret collects nothing, and the device stays known after a restart", async () => {
  const pairing = await open();
  const started = pairing.start("Android, Chrome", `100.64.0.${String(++source)}`);
  pairing.answer(started.id, "allow");
  expect((await pairing.claim(started.id, "guess")).state).toBe("expired");
  expect((await pairing.claim("unknown", started.secret)).state).toBe("expired");
  const token = (await pairing.claim(started.id, started.secret)).token ?? "";
  const again = await open();
  expect(again.isValid(token)).toBe(true);
  expect(again.isValid("other")).toBe(false);
  expect(again.isValid("")).toBe(false);
});

test("a denied request says so once, and gives no token", async () => {
  const pairing = await open();
  const started = pairing.start("Device", `100.64.0.${String(++source)}`);
  expect(pairing.answer(started.id, "deny")).toBe(true);
  expect(pairing.answer(started.id, "allow")).toBe(false);
  expect(await pairing.claim(started.id, started.secret)).toEqual({ state: "denied" });
  expect(pairing.list(null)).toEqual([]);
});

test("a request ends after five minutes, and an allowed one must be collected in five more", async () => {
  const pairing = await open();
  const late = pairing.start("Device", `100.64.0.${String(++source)}`);
  clock += 5 * 60_000;
  expect(pairing.pending()).toEqual([]);
  expect(pairing.answer(late.id, "allow")).toBe(false);
  expect((await pairing.claim(late.id, late.secret)).state).toBe("expired");
  const slow = pairing.start("Device", `100.64.0.${String(++source)}`);
  clock += 4 * 60_000;
  pairing.answer(slow.id, "allow");
  clock += 5 * 60_000;
  expect((await pairing.claim(slow.id, slow.secret)).state).toBe("expired");
  expect(pairing.list(null)).toEqual([]);
});

test("one device holds one waiting request, and at most five wait at once", async () => {
  const pairing = await open();
  const first = pairing.start("Device", "phone");
  const second = pairing.start("Device", "phone");
  expect(pairing.pending().map((entry) => entry.id)).toEqual([second.id]);
  expect((await pairing.claim(first.id, first.secret)).state).toBe("expired");
  expect(events).toContain("settled expired");
  for (let index = 0; index < 4; index += 1) pairing.start("Device", `other ${String(index)}`);
  expect(() => pairing.start("Device", "one more")).toThrow(HttpError);
  pairing.answer(second.id, "deny");
  pairing.start("Device", "one more");
  clock += 5 * 60_000;
  expect(pairing.start("Device", "later").code).toHaveLength(4);
});

test("the list marks the current device, and a removed device loses access", async () => {
  const pairing = await open();
  const tokens: string[] = [];
  for (const label of ["Phone", "Tablet"]) {
    const started = pairing.start(label, label);
    pairing.answer(started.id, "allow");
    tokens.push((await pairing.claim(started.id, started.secret)).token ?? "");
  }
  const listed = pairing.list(tokens[1] ?? null);
  expect(listed.map((device) => [device.label, device.current])).toEqual([
    ["Phone", false],
    ["Tablet", true],
  ]);
  expect(listed[0]?.id).toHaveLength(16);
  expect(await pairing.remove(listed[0]?.id ?? "")).toBe(true);
  expect(await pairing.remove("nothing")).toBe(false);
  expect(pairing.isValid(tokens[0] ?? "")).toBe(false);
  expect(pairing.isValid(tokens[1] ?? "")).toBe(true);
  expect((await open()).isValid(tokens[0] ?? "")).toBe(false);
});
