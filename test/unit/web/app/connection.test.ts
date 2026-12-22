import { expect, test } from "bun:test";
import { connectionWords, isLocalPage, openAgainText } from "../../../../src/web/app/connection.ts";

test("a page is local only on a loopback name", () => {
  expect(isLocalPage("localhost")).toBe(true);
  expect(isLocalPage("127.0.0.1")).toBe(true);
  expect(isLocalPage("[::1]")).toBe(true);
  expect(isLocalPage("home-pc.tail1234.ts.net")).toBe(false);
});

test("another device always says how it reaches the computer", () => {
  expect(connectionWords({ local: false, connected: true, tried: true })).toBe("connected");
  expect(connectionWords({ local: false, connected: false, tried: false })).toBe("connecting");
  expect(connectionWords({ local: false, connected: false, tried: true })).toBe("reconnecting");
});

test("the computer itself speaks only once Agent Hub does not answer", () => {
  expect(connectionWords({ local: true, connected: true, tried: true })).toBeNull();
  expect(connectionWords({ local: true, connected: false, tried: false })).toBeNull();
  expect(connectionWords({ local: true, connected: false, tried: true })).toBe("reconnectingHere");
});

test("the way to open Agent Hub again is the Start menu on Windows, and the apps elsewhere", () => {
  expect(openAgainText("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140")).toBe("openFromStartMenu");
  expect(openAgainText("Mozilla/5.0 (X11; Linux x86_64) Firefox/140")).toBe("openFromApps");
});
