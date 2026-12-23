import webPage from "../web/index.html";
import { webFiles } from "../web/static.ts";
import { runCli } from "./cli/index.ts";
import { buildInfo } from "./platform/build.ts";
import { endCommands } from "./platform/command.ts";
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

// The server has stopped and its lock is free. A program that it only asked something, such as PowerShell, must not
// keep this process until it answers: the supervisor would kill it. An AI that ends and an update get their time.
if (process.argv[2] === "run") endCommands();
