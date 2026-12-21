import { expect, test } from "bun:test";
import { qrCodeShape } from "../../../../../src/web/features/remote/qr.ts";
import { setupScreen } from "../../../../../src/web/features/remote/setup-steps.ts";

test("each state of the computer is one numbered screen, then the phone, then the address", () => {
  expect(setupScreen("install", false)).toEqual({ screen: "install", number: 1 });
  expect(setupScreen("start", false)).toEqual({ screen: "start", number: 2 });
  expect(setupScreen("sign_in", true)).toEqual({ screen: "sign_in", number: 3 });
  expect(setupScreen("https", false)).toEqual({ screen: "https", number: 4 });
  expect(setupScreen("failed", false)).toEqual({ screen: "failed", number: 4 });
  expect(setupScreen("ready", false)).toEqual({ screen: "phone", number: 5 });
  expect(setupScreen("ready", true)).toEqual({ screen: "done", number: 5 });
});

test("the QR code is a square with a quiet border", () => {
  const shape = qrCodeShape("https://home-pc.tail1234.ts.net:7460");
  expect(shape.size).toBeGreaterThan(20);
  expect(shape.path).toStartWith("M4 4h1v1h-1z");
});
