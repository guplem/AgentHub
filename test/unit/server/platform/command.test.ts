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

// The second program keeps the output open after the first one was stopped.
test.skipIf(process.platform === "win32")(
  "a program that started another one is not waited for either",
  async () => {
    const before = Date.now();
    const result = await runCommand(["sh", "-c", "echo hi; sleep 8; true"], { timeoutMs: 300 });
    expect(Date.now() - before).toBeLessThan(4_000);
    expect(result.exitCode).not.toBe(0);
    expect(result.stdout).toBe("hi\n");
  },
  15_000,
);
