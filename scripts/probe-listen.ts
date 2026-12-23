// A probe for issue 195: can two programs of different users or rights listen on one port of Windows?
import { appendFileSync } from "node:fs";
const [kind = "", port = "7999", file = ""] = process.argv.slice(2);
const note = (text: string): void => {
  appendFileSync(file, `${kind} ${text}\n`);
};
try {
  const answer = (): Response => new Response(kind);
  Bun.serve({ hostname: "127.0.0.1", port: Number(port), fetch: answer });
  note("listens");
} catch (error) {
  note(`refused: ${String((error as NodeJS.ErrnoException).code)}`);
}
setTimeout(() => process.exit(0), 25_000);
