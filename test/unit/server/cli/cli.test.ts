import { expect, test } from "bun:test";
import { runCli } from "../../../../src/server/cli/index.ts";

async function cli(argv: string[]): Promise<{ code: number; out: string; err: string }> {
  let out = "";
  let err = "";
  const code = await runCli({
    argv,
    env: {},
    build: { version: "1.2.3", sha: "abc" },
    out: (text) => {
      out += text;
    },
    err: (text) => {
      err += text;
    },
  });
  return { code, out, err };
}

test("version prints the built-in version", async () => {
  expect(await cli(["version"])).toEqual({ code: 0, out: "1.2.3\n", err: "" });
});

test("help lists every command", async () => {
  const { code, out } = await cli(["help"]);
  expect(code).toBe(0);
  expect(out).toContain("run");
  expect(out).toContain("version");
});

test("an unknown command says so and exits with 2", async () => {
  const { code, err } = await cli(["fly"]);
  expect(code).toBe(2);
  expect(err).toContain("fly");
});
