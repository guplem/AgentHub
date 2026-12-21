import { expect, test } from "bun:test";
import { z } from "zod";
import { createRouter, get, HttpError, post } from "../../../../src/server/http/router.ts";

const request = (method: string, path: string, body?: string): Request =>
  new Request(`http://127.0.0.1${path}`, { method, ...(body === undefined ? {} : { body }) });

test("a route gets its path parameters", async () => {
  const route = createRouter([get("/api/agents/:id", ({ params }) => ({ id: params.id }))]);
  const response = await route(request("GET", "/api/agents/a%20b"));
  expect(await response?.json()).toEqual({ id: "a b" });
});

test("an unknown path gives null, a known path with another method gives 405", async () => {
  const route = createRouter([get("/api/a", () => "ok")]);
  expect(await route(request("GET", "/api/b"))).toBeNull();
  expect((await route(request("DELETE", "/api/a")))?.status).toBe(405);
});

test("a body is checked by its schema", async () => {
  const route = createRouter([post("/api/n", z.object({ n: z.number() }), ({ body }) => body.n + 1)]);
  expect(await (await route(request("POST", "/api/n", '{"n":1}')))?.json()).toBe(2);
  const bad = await route(request("POST", "/api/n", '{"n":"x"}'));
  expect(bad?.status).toBe(400);
  expect((await route(request("POST", "/api/n", "{")))?.status).toBe(400);
});

test("a handler that returns nothing answers 204, and an HttpError keeps its status", async () => {
  const route = createRouter([
    get("/api/none", () => undefined),
    get("/api/gone", () => {
      throw new HttpError(404, "No such agent");
    }),
  ]);
  expect((await route(request("GET", "/api/none")))?.status).toBe(204);
  const gone = await route(request("GET", "/api/gone"));
  expect(gone?.status).toBe(404);
  expect(await gone?.json()).toEqual({ error: "No such agent" });
});

test("a path with a broken escape matches no route", async () => {
  const route = createRouter([get("/api/agents/:id", ({ params }) => params.id)]);
  expect(await route(request("GET", "/api/agents/%E0%A4%A"))).toBeNull();
});
