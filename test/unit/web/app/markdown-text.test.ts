import { expect, test } from "bun:test";
import { markdownText } from "../../../../src/web/app/markdown-text.ts";

test("an answer copies as plain text, with its lists, tables and addresses", () => {
  const answer = [
    "## Ready",
    "I made **A day in Rome** and `notes`.",
    "1. One\n2. Two\n   - inside",
    "| Pupil | Mark |\n|---|---|\n| Bela | **6** |",
    "See [the museum](https://example.com/a) and [your file](exports/a.pdf).",
    "```\ncode *stays*\n```",
    "---",
  ].join("\n\n");
  expect(markdownText(answer)).toBe(
    [
      "Ready",
      "I made A day in Rome and notes.",
      "1. One\n2. Two\n  - inside",
      "Pupil\tMark\nBela\t6",
      "See the museum (https://example.com/a) and your file.",
      "code *stays*",
    ].join("\n\n"),
  );
  expect(markdownText("")).toBe("");
});
