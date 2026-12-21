// `bun scripts/smoke-binary.ts <binary> <version>`: checks a built binary. It prints its version,
// and it starts with the fake engine in a temporary home, answers the ping and serves the page.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [binaryArg, version] = process.argv.slice(2);
if (binaryArg === undefined || version === undefined) {
  console.error("Usage: bun scripts/smoke-binary.ts <binary> <version>");
  process.exit(2);
}
const binary = resolve(binaryArg);

function fail(message: string): never {
  console.error(`Smoke test failed: ${message}`);
  process.exit(1);
}

const printed = Bun.spawnSync([binary, "version"], { stdout: "pipe" }).stdout.toString().trim();
if (printed !== version) fail(`version printed "${printed}", expected "${version}"`);

const home = mkdtempSync(join(tmpdir(), "agenthub-smoke-"));
const port = "7480";
const server = Bun.spawn([binary, "run"], {
  env: { ...process.env, AGENTHUB_HOME: home, AGENTHUB_PORT: port, AGENTHUB_ENGINE: "fake" },
  stdout: "inherit",
  stderr: "inherit",
});
try {
  const base = `http://127.0.0.1:${port}`;
  let ping: unknown = null;
  for (let attempt = 0; attempt < 60 && ping === null; attempt += 1) {
    ping = await fetch(`${base}/api/system/ping`).then(
      (r) => (r.ok ? (r.json() as Promise<unknown>) : null),
      () => null,
    );
    if (ping === null) await Bun.sleep(500);
  }
  const answer = ping as { version?: string; fakeEngine?: boolean } | null;
  if (answer?.version !== version || answer.fakeEngine !== true)
    fail(`ping answered ${JSON.stringify(ping)}`);
  const page = await (await fetch(`${base}/`)).text();
  if (!page.includes('id="root"')) fail("the page has no root element");
  const icon = await fetch(`${base}/assets/icons/icon-192.png`);
  if (!(icon.headers.get("content-type") ?? "").includes("image/png"))
    fail("the manifest icon is not served");
  console.log(`Smoke test passed for ${binaryArg} ${version}.`);
} finally {
  server.kill();
  await server.exited;
  rmSync(home, { recursive: true, force: true });
}
