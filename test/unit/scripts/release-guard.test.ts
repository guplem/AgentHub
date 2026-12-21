import { expect, test } from "bun:test";
import { publishDecision } from "../../../scripts/lib/release-guard.ts";

test("the first release, and a newer one on top of the latest, publish", () => {
  expect(publishDecision("0.1.0", [], () => false)).toEqual({ publish: true });
  expect(publishDecision("0.2.0", ["v0.1.0", "v0.1.1"], () => true)).toEqual({ publish: true });
});

test("a re-run of an old commit after a newer release does not publish", () => {
  expect(publishDecision("0.1.1", ["v0.1.0", "v0.2.0"], () => true).publish).toBe(false);
  expect(publishDecision("0.2.0", ["v0.2.0"], () => true).publish).toBe(false);
});

test("a commit that does not include the latest release does not publish", () => {
  expect(publishDecision("0.3.0", ["v0.2.0"], () => false).publish).toBe(false);
});
