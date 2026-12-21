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

test("a feature may own more than one path, and the rest counts from the path that matched", () => {
  const agents = { path: "/", paths: ["/agents"] };
  const withAgents = [agents, { path: "/settings" }];
  expect(matchRoute(withAgents, "/")).toEqual({ feature: agents, rest: "/" });
  expect(matchRoute(withAgents, "/agents/abc/files")).toEqual({ feature: agents, rest: "/abc/files" });
  expect(matchRoute(withAgents, "/agents")).toEqual({ feature: agents, rest: "/" });
  expect(matchRoute(withAgents, "/other")).toBeNull();
});
