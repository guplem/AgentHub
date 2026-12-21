import { expect, test } from "bun:test";
import { isThisComputer } from "../../../../../src/web/features/desktop/this-computer.ts";

test("only the local address counts as this computer", () => {
  expect(isThisComputer("127.0.0.1")).toBe(true);
  expect(isThisComputer("localhost")).toBe(true);
  expect(isThisComputer("hub.example.ts.net")).toBe(false);
});
