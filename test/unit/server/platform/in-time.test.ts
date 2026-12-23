import { expect, test } from "bun:test";
import { join } from "node:path";
import { inTime } from "../../../../src/server/platform/in-time.ts";

test("the work counts when it is in time, and the other answer when it is not", async () => {
  expect(await inTime(Promise.resolve("done"), "late", 1_000)).toBe("done");
  expect(await inTime(new Promise<string>(() => undefined), "late", 5)).toBe("late");
});

// A timer that stays keeps the process. The supervisor stayed for 15 seconds after each stop, and launchd or a
// new start then found the old one.
test("a program that stopped a process ends at once", async () => {
  const module = JSON.stringify(join(import.meta.dir, "../../../../src/server/platform/long-process.ts"));
  const program = `
    const { systemLongProcessStarter } = await import(${module});
    const wait = [process.execPath, "-e", "setTimeout(() => {}, 1000)"];
    const child = systemLongProcessStarter(wait, { cwd: process.cwd(), environment: process.env });
    await child.stop(15_000);`;
  const main = Bun.spawn([process.execPath, "-e", program], { stdout: "ignore", stderr: "inherit" });
  const ended = await Promise.race([main.exited, Bun.sleep(8_000).then(() => "still there")]);
  main.kill();
  expect(ended).toBe(0);
}, 20_000);
