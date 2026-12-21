import { expect, test } from "bun:test";
import { guardRequest, localHosts } from "../../../../src/server/http/guard.ts";

const hosts = localHosts(7460);
const request = (headers: Record<string, string>): Request =>
  new Request("http://127.0.0.1:7460/api/system/ping", { headers });

test("the local addresses pass", () => {
  expect(guardRequest(request({ host: "127.0.0.1:7460" }), hosts)).toBeNull();
  expect(
    guardRequest(request({ host: "localhost:7460", origin: "http://localhost:7460" }), hosts),
  ).toBeNull();
});

test("another host is refused, which stops DNS rebinding", () => {
  expect(guardRequest(request({ host: "evil.example:7460" }), hosts)).toBe("Host not allowed");
  expect(guardRequest(request({ host: "127.0.0.1:7461" }), hosts)).toBe("Host not allowed");
});

test("a page from another origin is refused", () => {
  expect(guardRequest(request({ host: "127.0.0.1:7460", origin: "http://evil.example" }), hosts)).toBe(
    "Origin not allowed",
  );
});

test("hosts added later pass too", () => {
  const more = [...hosts, "hub.tail1234.ts.net"];
  expect(
    guardRequest(request({ host: "hub.tail1234.ts.net", origin: "https://hub.tail1234.ts.net" }), more),
  ).toBeNull();
});
