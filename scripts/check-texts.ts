// Fails on a text that a person reads but that is not in a catalogue. Put each such text in the
// `messages.ts` of its area, in English, Spanish and Catalan, and show it with `useT`. The texts
// of the website are in `site/texts/`.
import { readFileSync } from "node:fs";
import { findLooseTexts } from "./lib/texts.ts";

const files = [...new Bun.Glob("{src/web,site}/**/*.tsx").scanSync({ dot: false })].sort();
const found = files.flatMap((file) => findLooseTexts(file, readFileSync(file, "utf8")));
if (found.length > 0) {
  console.error("These texts are not in a catalogue. Move each one to the messages.ts of its area:");
  for (const text of found) console.error(`  ${text.file}:${String(text.line)}  ${text.text}`);
  process.exit(1);
}
