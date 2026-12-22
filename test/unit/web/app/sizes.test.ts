import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compactQuery } from "../../../../src/web/app/scale.ts";

const root = join(import.meta.dir, "../../../..");
const read = (file: string): string => readFileSync(join(root, file), "utf8").replaceAll("\r\n", "\n");
const tokens = read("src/web/app/styles/tokens.css");

// The names that a block of tokens.css sets.
function names(start: string): string[] {
  const at = tokens.indexOf(start);
  if (at < 0) throw new Error(`tokens.css has no ${start}`);
  const from = at + start.length;
  return [...tokens.slice(from, tokens.indexOf("}", from)).matchAll(/(--[a-z-]+):/g)].map(
    (match) => match[1] ?? "",
  );
}

test("the compact scale is for a wide window with a mouse, and the page asks the same question", () => {
  expect(tokens).toContain(`@media ${compactQuery} {`);
});

test("each compact size has a large one, which the first-run setup keeps", () => {
  const large = names(":root,\n.shell--focus {");
  const compact = names(`@media ${compactQuery} {\n  :root {`);
  expect(compact.length).toBeGreaterThan(20);
  expect(compact.filter((name) => !large.includes(name))).toEqual([]);
});

// The larger text setting of a browser changes only sizes in rem.
test("no text size is in px", () => {
  const styles = [...new Bun.Glob("src/**/*.css").scanSync({ cwd: root })];
  expect(styles.length).toBeGreaterThan(20);
  const wrong = styles.flatMap((file) =>
    [...read(file).matchAll(/(?:font-size|--text-[a-z]+):[^;]*\dpx[^;]*;/g)].map(
      (match) => `${file}: ${match[0]}`,
    ),
  );
  expect(wrong).toEqual([]);
});
