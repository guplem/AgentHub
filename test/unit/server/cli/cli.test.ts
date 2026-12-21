import { expect, test } from "bun:test";
import { cli } from "./harness.ts";

test("version prints the built-in version", async () => {
  expect(await cli(["version"])).toEqual({ code: 0, out: "1.2.3\n", err: "" });
});

test("help lists every command", async () => {
  const { code, out } = await cli(["help"]);
  expect(code).toBe(0);
  for (const name of ["port", "run", "status", "version"]) expect(out).toContain(name);
});

test("an unknown command says so and exits with 2", async () => {
  const { code, err } = await cli(["fly"]);
  expect(code).toBe(2);
  expect(err).toContain("fly");
});
