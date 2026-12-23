// `bun scripts/smoke-ais.ts`: installs each AI on this computer as the page does, with the short PATH of
// a start at sign-in, and finds it again. It needs the servers of the vendors, so it is no part of
// `check`: `.github/workflows/ais.yml` runs it on a Mac.
import { homedir } from "node:os";
import { adapters } from "../src/server/engine/adapters.ts";

const short = "/usr/bin:/bin:/usr/sbin:/sbin";
process.env["PATH"] = short;
const results = await Promise.all(
  adapters.map(async ({ name, create }) => {
    const { setup } = create({ HOME: homedir(), PATH: short, TMPDIR: process.env["TMPDIR"] });
    try {
      await setup.install(() => undefined, new AbortController().signal);
      const status = await setup.detect();
      return { name, good: status.installed && !status.loggedIn, text: JSON.stringify(status) };
    } catch (error) {
      return { name, good: false, text: `${String(error)} ${JSON.stringify(error)}` };
    }
  }),
);
for (const { name, good, text } of results) console.log(`${good ? "[ok]" : "[failed]"} ${name}: ${text}`);
process.exit(results.every((result) => result.good) ? 0 : 1);
