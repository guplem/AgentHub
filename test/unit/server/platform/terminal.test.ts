import { expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { startInPipes } from "../../../../src/server/platform/terminal.ts";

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
