import { expect, test } from "bun:test";
import { keyBytes, platformOf, pushSupport } from "../../../../../src/web/features/remote/phone.ts";

test("the install steps follow the device", () => {
  expect(
    platformOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Safari/604.1"),
  ).toBe("iphone");
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15";
  expect(platformOf(mac, 5)).toBe("iphone");
  expect(platformOf(mac, 0)).toBe("other");
  expect(platformOf("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/131.0 Mobile Safari/537.36")).toBe(
    "android",
  );
  expect(platformOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0")).toBe("other");
});

test("on iPhone, notifications wait for the app on the home screen", () => {
  const base = { hasPushManager: true, secure: true };
  expect(pushSupport({ ...base, platform: "iphone", standalone: false })).toBe("needs-install");
  expect(pushSupport({ ...base, platform: "iphone", standalone: true })).toBe("ready");
  expect(pushSupport({ ...base, platform: "android", standalone: false })).toBe("ready");
  expect(pushSupport({ ...base, platform: "other", standalone: false, secure: false })).toBe("unsupported");
  expect(pushSupport({ ...base, platform: "other", standalone: false, hasPushManager: false })).toBe(
    "unsupported",
  );
});

test("a base64url key becomes its bytes", () => {
  expect([...keyBytes("BAE")]).toEqual([4, 1]);
  expect([...keyBytes("_-8")]).toEqual([255, 239]);
});
