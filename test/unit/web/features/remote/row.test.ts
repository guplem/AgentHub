import { expect, test } from "bun:test";
import { devicesRowKey } from "../../../../../src/web/features/remote/row.ts";

test("the row of the other devices never says connected while the way to them is away", () => {
  expect(devicesRowKey({ step: "ready", broken: false }, 2)).toBe("rowMany");
  expect(devicesRowKey({ step: "ready", broken: false }, 1)).toBe("rowOne");
  expect(devicesRowKey({ step: "ready", broken: false }, 0)).toBe("rowReady");
  expect(devicesRowKey({ step: "start", broken: false }, 2)).toBe("rowAway");
  expect(devicesRowKey({ step: "start", broken: false }, 1)).toBe("rowAwayOne");
  expect(devicesRowKey({ step: "start", broken: true }, 2)).toBe("rowBroken");
  expect(devicesRowKey({ step: "install", broken: false }, 0)).toBe("rowNone");
});
