// `bun run site:links [folder]`: asks each address outside the site whether it still answers. The
// deploy runs it as a warning. The links inside the site have their own test.
import { outsideAddresses } from "./lib/links.ts";
import { siteAddress } from "./config.ts";

const folder = process.argv[2] ?? "dist/site";
const addresses = outsideAddresses(folder).filter((address) => !address.startsWith(siteAddress));
const answers = await Promise.all(
  addresses.map(async (address) => {
    try {
      const { status } = await fetch(address, { signal: AbortSignal.timeout(20_000) });
      return { address, status: String(status), fine: status < 400 };
    } catch (error) {
      return { address, status: error instanceof Error ? error.message : "no answer", fine: false };
    }
  }),
);
for (const { address, status, fine } of answers)
  process.stdout.write(`${fine ? "ok  " : "FAIL"} ${status} ${address}\n`);
process.exit(answers.every(({ fine }) => fine) ? 0 : 1);
