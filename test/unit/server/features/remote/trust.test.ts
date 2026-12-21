import { expect, test } from "bun:test";
import {
  deviceCookie,
  deviceCookieHeader,
  deviceLabel,
  deviceToken,
  isLocalRequest,
  readCookie,
} from "../../../../../src/server/features/remote/trust.ts";

const request = (headers: Record<string, string>): Request =>
  new Request("http://127.0.0.1:7460/api/x", { headers });

test("a request to a local host with no proxy header is local", () => {
  expect(isLocalRequest(request({ host: "127.0.0.1:7460" }))).toBe(true);
  expect(isLocalRequest(request({ host: "localhost:7460" }))).toBe(true);
  expect(isLocalRequest(request({ host: "LOCALHOST:7460" }))).toBe(true);
});

test("a request through Tailscale is never local", () => {
  expect(isLocalRequest(request({ host: "hub.tail1234.ts.net:7460" }))).toBe(false);
  expect(isLocalRequest(request({ host: "hub.tail1234.ts.net" }))).toBe(false);
});

test("a header that a proxy adds makes even a local host remote", () => {
  for (const name of [
    "x-forwarded-for",
    "x-forwarded-proto",
    "x-forwarded-host",
    "forwarded",
    "tailscale-user-login",
  ])
    expect(isLocalRequest(request({ host: "127.0.0.1:7460", [name]: "100.64.0.2" }))).toBe(false);
});

test("a request with no host, or a host that only starts like a local one, is remote", () => {
  const noHost = request({});
  noHost.headers.delete("host");
  expect(isLocalRequest(noHost)).toBe(false);
  expect(isLocalRequest(request({ host: "127.0.0.1.evil.example:7460" }))).toBe(false);
  expect(isLocalRequest(request({ host: "localhost.evil.example" }))).toBe(false);
});

test("the device cookie is read among others", () => {
  expect(readCookie(request({ cookie: `a=1; ${deviceCookie}=tok%3Den; b=2` }), deviceCookie)).toBe("tok=en");
  expect(readCookie(request({ cookie: "a=1" }), deviceCookie)).toBeNull();
  expect(readCookie(request({}), deviceCookie)).toBeNull();
  expect(readCookie(request({ cookie: `${deviceCookie}=%E0%A4%A` }), deviceCookie)).toBeNull();
});

test("the device token comes from the secure cookie first, then the plain one", () => {
  expect(deviceToken(request({ cookie: `${deviceCookie}=plain; __Host-${deviceCookie}=secure` }))).toBe(
    "secure",
  );
  expect(deviceToken(request({ cookie: `${deviceCookie}=plain` }))).toBe("plain");
  expect(deviceToken(request({}))).toBeNull();
});

test("the cookie is HttpOnly, strict, long-lived, and Secure over HTTPS", () => {
  const plain = deviceCookieHeader(request({ host: "127.0.0.1:7460" }), "abc");
  expect(plain).toContain(`${deviceCookie}=abc`);
  expect(plain).toContain("HttpOnly");
  expect(plain).toContain("SameSite=Strict");
  expect(plain).toContain("Path=/");
  expect(plain).toContain("Max-Age=34560000");
  expect(plain).not.toContain("Secure");
  const secure = deviceCookieHeader(
    request({ host: "hub.tail1234.ts.net", "x-forwarded-proto": "https" }),
    "abc",
  );
  expect(secure).toContain("Secure");
  expect(deviceCookieHeader(request({ host: "hub.tail1234.ts.net" }), "abc")).toContain("Secure");
});

test("a device gets a plain name from its browser", () => {
  const iphone =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const android =
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  const windows =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
  expect(deviceLabel(iphone)).toBe("iPhone, Safari");
  expect(deviceLabel(android)).toBe("Android, Chrome");
  expect(deviceLabel(windows)).toBe("Windows, Edge");
  expect(deviceLabel("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) CriOS/131")).toBe("iPad, Chrome");
  expect(deviceLabel("Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0")).toBe(
    "Linux, Firefox",
  );
  expect(deviceLabel(null)).toBe("Device");
});
