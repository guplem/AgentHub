import { expect, test } from "bun:test";
import { CommandMissingError } from "../../../../src/server/platform/command.ts";
import {
  connectRpc,
  RpcClosedError,
  RpcError,
  type RpcHandlers,
  type RpcPeer,
} from "../../../../src/server/platform/json-rpc.ts";
import { startPipeProcess } from "../../../../src/server/platform/pipe-process.ts";

const environment = Object.fromEntries(
  Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
);

// Runs a small program that handles each message `m` with `say(message)`.
function start(body: string, handlers: Partial<RpcHandlers> = {}): RpcPeer {
  const program = `
    const say = (m) => process.stdout.write(JSON.stringify(m) + "\\n");
    for await (const line of console) { const m = JSON.parse(line); ${body} }`;
  return connectRpc(startPipeProcess([process.execPath, "-e", program], { cwd: ".", environment }), {
    notification: () => undefined,
    request: () => Promise.reject(new RpcError(-32601, "no")),
    ...handlers,
  });
}

test("a request gets its result, also after lines that are not messages", async () => {
  const peer = start(`console.log("WARNING: hello"); say({ id: m.id, result: { echo: m.params.text } });`);
  expect(await peer.request("echo", { text: "olé\u2028" })).toEqual({ echo: "olé\u2028" });
  await peer.close(2_000);
});

test("an error answer keeps its code", async () => {
  const peer = start(`say({ id: m.id, error: { code: -32000, message: "Authentication required" } });`);
  const error: unknown = await peer.request("x", {}).catch((caught: unknown) => caught);
  expect(error instanceof RpcError && [error.code, error.message]).toEqual([
    -32000,
    "Authentication required",
  ]);
  await peer.close(2_000);
});

test("the program can tell and ask, and its string ids come back", async () => {
  const told: string[] = [];
  const peer = start(
    `if (m.method === "go") { say({ method: "note", params: { n: 1 } }); say({ id: "a", method: "ask", params: {} }); globalThis.go = m.id; }
     else say({ id: globalThis.go, result: { got: m } });`,
    {
      notification: (method) => void told.push(method),
      request: () => Promise.resolve({ yes: true }),
    },
  );
  expect(await peer.request("go", {})).toEqual({ got: { jsonrpc: "2.0", id: "a", result: { yes: true } } });
  expect(told).toEqual(["note"]);
  await peer.close(2_000);
});

test("a program that ends rejects what waits, with its last words", async () => {
  const peer = start(`process.stderr.write("out of memory\\n"); await Bun.sleep(100); process.exit(1);`);
  const error: unknown = await peer.request("x", {}).catch((caught: unknown) => caught);
  expect(error instanceof RpcClosedError && error.message).toBe("out of memory");
  await peer.closed;
  expect(await peer.request("y", {}).catch((caught: unknown) => caught)).toBeInstanceOf(RpcClosedError);
});

test("a request with a time limit does not wait for ever", async () => {
  const peer = start("");
  expect(await peer.request("x", {}, 50).catch((caught: unknown) => caught)).toBeInstanceOf(RpcClosedError);
  await peer.close(2_000);
});

test("a missing program says so", () => {
  expect(() => startPipeProcess(["agenthub-no-such-program"], { cwd: ".", environment })).toThrow(
    CommandMissingError,
  );
});
