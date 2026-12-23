import webPage from "../web/index.html";
import { webFiles } from "../web/static.ts";
import { runCli } from "./cli/index.ts";
import { buildInfo } from "./platform/build.ts";
import { realSystem } from "./platform/system.ts";

process.exitCode = await runCli({
  argv: process.argv.slice(2),
  env: process.env,
  build: buildInfo(),
  system: realSystem(),
  webPage,
  webFiles,
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
});

// The server has stopped and its lock is free. A program that it asked something, such as PowerShell, can still
// take long, and must not keep this process: the supervisor would kill it. A last write gets a moment.
if (process.argv[2] === "run")
  setTimeout(() => {
    process.exit(process.exitCode);
  }, 2_000).unref();
