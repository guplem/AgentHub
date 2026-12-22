import { expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { screenOf } from "../../../../src/server/platform/terminal-screen.ts";
import { startInPipes, startTerminal } from "../../../../src/server/platform/terminal.ts";

const environment = Object.fromEntries(
  Object.entries(process.env).flatMap(([name, value]) => (value === undefined ? [] : [[name, value]])),
);

test("a stop ends a program that runs in pipes", async () => {
  const program = startInPipes(
    [process.execPath, "-e", "console.log('ready'); setInterval(() => {}, 1000)"],
    {
      cwd: tmpdir(),
      environment,
      timeoutMs: 60_000,
    },
  );
  await new Promise<void>((resolve) => {
    program.onOutput(resolve);
    if (program.output() !== "") resolve();
  });
  program.stop();
  const ended = await Promise.race([program.exited.then(() => true), Bun.sleep(4000).then(() => false)]);
  expect(ended).toBe(true);
}, 20_000);

test("typing after the end of the program does nothing", async () => {
  const command = [process.execPath, "-e", ""];
  for (const start of [startTerminal, startInPipes]) {
    const program = start(command, { cwd: tmpdir(), environment, timeoutMs: 60_000 });
    await program.exited;
    expect(() => {
      program.write("late\r");
    }).not.toThrow();
  }
}, 20_000);

test("a terminal link counts only when it is whole", () => {
  const link = "\u001b]8;;https://example.com/a?b=c";
  expect(screenOf(link, 0).links).toEqual([]);
  expect(screenOf(`${link}\u0007`, 0).links).toEqual(["https://example.com/a?b=c"]);
});
