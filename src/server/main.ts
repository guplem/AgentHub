import webPage from "../web/index.html";
import { webFiles } from "../web/static.ts";
import { runCli } from "./cli/index.ts";
import { buildInfo } from "./platform/build.ts";

process.exitCode = await runCli({
  argv: process.argv.slice(2),
  env: process.env,
  build: buildInfo(),
  webPage,
  webFiles,
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
});
