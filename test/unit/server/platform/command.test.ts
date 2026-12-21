import { expect, test } from "bun:test";
import { CommandMissingError, runCommand } from "../../../../src/server/platform/command.ts";

test("a program runs and gives its output and exit code", async () => {
  const result = await runCommand(
    [process.execPath, "-e", "console.log('hi'); console.error('oh'); process.exit(3)"],
    {
      timeoutMs: 10_000,
    },
  );
  expect(result).toEqual({ exitCode: 3, stdout: "hi\n", stderr: "oh\n" });
});

test("a missing program says so", async () => {
  const failure = await runCommand(["agenthub-no-such-program"], { timeoutMs: 1000 }).then(
    () => null,
    (error: unknown) => error,
  );
  expect(failure).toBeInstanceOf(CommandMissingError);
});

test("a program that takes too long is stopped", async () => {
  const result = await runCommand([process.execPath, "-e", "setTimeout(() => {}, 60000)"], {
    timeoutMs: 200,
  });
  expect(result.exitCode).not.toBe(0);
});
