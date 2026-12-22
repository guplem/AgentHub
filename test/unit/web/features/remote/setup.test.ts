import { expect, test } from "bun:test";
import { qrCodeShape } from "../../../../../src/web/features/remote/qr.ts";
import {
  lookAfter,
  lookAfterSignIn,
  shouldPoll,
  stepNumber,
} from "../../../../../src/web/features/remote/setup-steps.ts";

test("each state of the computer is one numbered step, and the phone is the last", () => {
  expect(
    ["install", "start", "sign_in", "https", "failed", "ready"].map((step) => stepNumber(step as never)),
  ).toEqual([1, 2, 3, 4, 4, 5]);
});

test("the page asks again on its own only while a step waits and the page is seen", () => {
  expect(shouldPoll("install", false)).toBe(true);
  expect(shouldPoll("install", true)).toBe(false);
  expect(shouldPoll("failed", false)).toBe(false);
  expect(shouldPoll("ready", false)).toBe(false);
  expect(shouldPoll(undefined, false)).toBe(false);
});

test("the QR code is a square with a quiet border", () => {
  const shape = qrCodeShape("https://home-pc.tail1234.ts.net:7460");
  expect(shape.size).toBeGreaterThan(20);
  expect(shape.path).toStartWith("M4 4h1v1h-1z");
});

test("a press that finds the same step says so, and a new step says nothing", () => {
  expect(lookAfter("install", "install")).toBe("same");
  expect(lookAfter("install", "start")).toBe("idle");
  expect(lookAfter("https", "ready")).toBe("idle");
  expect(lookAfter(undefined, "install")).toBe("idle");
});

test("the first refusal shows its steps, and only a second one says that they did not help", () => {
  expect(lookAfterSignIn(null, "operator")).toBe("idle");
  expect(lookAfterSignIn("operator", "operator")).toBe("same");
  expect(lookAfterSignIn("operator", null)).toBe("idle");
});
