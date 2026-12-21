import { expect, test } from "bun:test";
import { matchRoute } from "../../../../src/web/app/routes.ts";

const features = [{ path: "/" }, { path: "/agents" }, { path: "/agents/new" }, { path: "/settings" }];

test("the longest matching path wins, and gives the rest of the address", () => {
  expect(matchRoute(features, "/agents/abc")).toEqual({ feature: { path: "/agents" }, rest: "/abc" });
  expect(matchRoute(features, "/agents/new")).toEqual({ feature: { path: "/agents/new" }, rest: "/" });
  expect(matchRoute(features, "/settings")).toEqual({ feature: { path: "/settings" }, rest: "/" });
});

test("home owns only the root, so an unknown address matches nothing", () => {
  expect(matchRoute(features, "/")?.feature.path).toBe("/");
  expect(matchRoute(features, "/nowhere")).toBeNull();
  expect(matchRoute(features, "/agentsx")).toBeNull();
});
