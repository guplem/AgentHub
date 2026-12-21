import { afterAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApprovalGate, Remembered } from "../../../../../src/server/features/engines/approvals.ts";
import { jsonStore } from "../../../../../src/server/state/store.ts";
import type { ApprovalRequest } from "../../../../../src/shared/engine-port.ts";

const folder = await mkdtemp(join(tmpdir(), "agenthub-gate-"));
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

const file = join(folder, "permissions.json");
const gate = (): ReturnType<typeof createApprovalGate> =>
  createApprovalGate(jsonStore(file, Remembered, () => ({})));
const write: ApprovalRequest = {
  requestId: "r1",
  toolName: "Write",
  summary: "Write to Documents/exam.pdf",
  actionKind: "write-outside",
};
const agent = { id: "agent-1", fullTrust: false };

test("the person is asked, and Do not ask again is kept across a restart", async () => {
  const asked: string[] = [];
  const answer = await gate().answer(agent, write, (request) => {
    asked.push(request.requestId);
    return Promise.resolve({ answer: "allow", remember: true });
  });
  expect(answer).toBe("allow");
  expect(asked).toEqual(["r1"]);
  const again = await gate().answer(agent, { ...write, requestId: "r2" }, () => {
    throw new Error("asked again");
  });
  expect(again).toBe("allow");
  expect(await gate().remembered("agent-1")).toEqual(["write-outside"]);
});

test("another kind, or another agent, is still asked", async () => {
  let asked = 0;
  const ask = (): Promise<{ answer: "deny"; remember: false }> => {
    asked += 1;
    return Promise.resolve({ answer: "deny", remember: false });
  };
  expect(await gate().answer(agent, { ...write, actionKind: "network" }, ask)).toBe("deny");
  expect(await gate().answer({ id: "agent-2", fullTrust: false }, write, ask)).toBe("deny");
  expect(asked).toBe(2);
});

test("a denial is never remembered, and full trust never asks", async () => {
  await gate().answer({ id: "agent-3", fullTrust: false }, write, () =>
    Promise.resolve({ answer: "deny", remember: true }),
  );
  expect(await gate().remembered("agent-3")).toEqual([]);
  const trusted = await gate().answer({ id: "agent-3", fullTrust: true }, write, () => {
    throw new Error("asked");
  });
  expect(trusted).toBe("allow");
});

test("forget clears one agent's choices", async () => {
  await gate().forget("agent-1");
  expect(await gate().remembered("agent-1")).toEqual([]);
});
