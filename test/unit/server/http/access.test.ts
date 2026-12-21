import { expect, test } from "bun:test";
import { accessChecks, type AccessDecision } from "../../../../src/server/http/access.ts";

const request = new Request("http://127.0.0.1:7460/api/x");
const refuse = (status: number): AccessDecision => ({
  allowed: false,
  response: new Response(null, { status }),
});

test("with no check, every request passes", async () => {
  expect((await accessChecks().run(request)).allowed).toBe(true);
});

test("the first refusal wins, and an undo removes its check", async () => {
  const checks = accessChecks();
  const undo = checks.add(() => refuse(401));
  checks.add(() => refuse(403));
  const first = await checks.run(request);
  expect(first.allowed ? 0 : first.response.status).toBe(401);
  undo();
  const second = await checks.run(request);
  expect(second.allowed ? 0 : second.response.status).toBe(403);
});

test("a request passes as revoked once any check says so", async () => {
  const checks = accessChecks();
  let gone = false;
  checks.add(() => ({ allowed: true, revoked: () => gone }));
  checks.add(() => ({ allowed: true }));
  const decision = await checks.run(request);
  if (!decision.allowed) throw new Error("refused");
  expect(decision.revoked?.()).toBe(false);
  gone = true;
  expect(decision.revoked?.()).toBe(true);
});
