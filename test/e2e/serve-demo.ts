// `bun run demo`: the app with the fake engine, a temporary home and example data.
import { rmSync } from "node:fs";
import { startApp } from "../../src/server/app.ts";
import webPage from "../../src/web/index.html";
import { webFiles } from "../../src/web/static.ts";
import { demoSetup, keepMarkerFresh, removeOldDemoHomes } from "./demo-home.ts";

removeOldDemoHomes();
const setup = demoSetup(process.env);
keepMarkerFresh(setup.home);
const app = await startApp({ env: setup.env, webPage, webFiles, demo: true });
console.log(`Agent Hub demo at ${app.url} (home ${setup.home})`);

const stop = async (): Promise<void> => {
  await app.stop();
  if (setup.temporary) rmSync(setup.home, { recursive: true, force: true });
  process.exit(0);
};
process.once("SIGINT", () => void stop());
process.once("SIGTERM", () => void stop());
