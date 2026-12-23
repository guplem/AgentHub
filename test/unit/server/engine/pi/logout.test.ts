import { expect, test } from "bun:test";
import { piLogout } from "../../../../../src/server/engine/pi/logout.ts";
import { scriptedPi, type PiScript, type Started } from "./scripted.ts";

const notify = (record: Record<string, unknown>): Record<string, unknown> => ({
  type: "extension_ui_request",
  id: crypto.randomUUID(),
  method: "notify",
  message: `agenthub-login:${JSON.stringify(record)}`,
});
const providers = [
  { id: "openrouter", loggedIn: true },
  { id: "groq", loggedIn: false },
  { id: "github-copilot", loggedIn: true },
];

function signOut(script: PiScript, started: Started, limitMs?: number): Promise<void> {
  const options = {
    command: ["pi"],
    start: scriptedPi(script, started),
    loginExtensionFile: () => "/tmp/agenthub-login.ts",
    cwd: "/home/ana",
    environment: {},
  };
  return piLogout(options, limitMs);
}
const prompts = (started: Started): unknown[] =>
  started.sent.filter((record) => record["type"] === "prompt").map((record) => record["message"]);

test("signing out of pi ends every login that it has, one after another", async () => {
  const started: Started = { commands: [], sent: [] };
  const reply: PiScript["reply"] = (prompt, send) => {
    if (prompt.endsWith(" list")) send(notify({ type: "providers", providers }));
    else send(notify({ type: "done" }));
    send(notify({ type: "end" }));
  };
  await signOut({ reply }, started);
  expect(prompts(started)).toEqual([
    "/agenthub-login list",
    "/agenthub-login logout openrouter",
    "/agenthub-login logout github-copilot",
  ]);
});

test("a pi that refuses, ends or hangs is an error", async () => {
  const started = (): Started => ({ commands: [], sent: [] });
  const reply: PiScript["reply"] = (_, send) => {
    send(notify({ type: "failed", message: "The file is locked." }));
  };
  const said = (work: Promise<void>): Promise<unknown> => work.catch((error: unknown) => String(error));
  expect(await said(signOut({ reply }, started()))).toContain("The file is locked.");
  expect(await said(signOut({ crash: true }, started()))).toContain("ended");
  expect(await said(signOut({ reply: () => undefined }, started(), 20))).toContain("in time");
});
