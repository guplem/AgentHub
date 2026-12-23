import { describe, expect, test } from "bun:test";
import { parseMarkdown, safeExternal } from "../../../../src/web/app/markdown.ts";
import { parseInline, type MdInline } from "../../../../src/web/app/markdown-inline.ts";

const text = (s: string): MdInline => ({ t: "text", text: s });

describe("blocks", () => {
  test("headings", () => {
    expect(parseMarkdown("# One\n###### Six")).toEqual([
      { t: "heading", level: 1, inline: [text("One")] },
      { t: "heading", level: 6, inline: [text("Six")] },
    ]);
  });
  test("paragraphs join lines and split on blank lines", () => {
    const blocks = parseMarkdown("a\nb\n\nc");
    expect(blocks).toEqual([
      { t: "paragraph", inline: [text("a b")] },
      { t: "paragraph", inline: [text("c")] },
    ]);
  });
  test("handles CRLF", () => {
    expect(parseMarkdown("a\r\n\r\nb")).toHaveLength(2);
  });
  test("lists, ordered lists and one level of nesting", () => {
    const [ul, ol] = parseMarkdown("- a\n* b\n  - c\n  - d\n\n1. x\n2. y");
    expect(ul).toMatchObject({ t: "list", ordered: false });
    if (ul?.t !== "list") throw new Error("list");
    expect(ul.items).toHaveLength(2);
    expect(ul.items[1]?.sub?.items.map((i) => i.inline)).toEqual([[text("c")], [text("d")]]);
    expect(ol).toMatchObject({ t: "list", ordered: true });
  });
  test("a list goes on with its own numbers after something in between", () => {
    const starts = parseMarkdown("1. a\n\n```\ncode\n```\n\n2. b\n\n- c\n\n3) d").flatMap((block) =>
      block.t === "list" && block.ordered ? [block.start] : [],
    );
    expect(starts).toEqual([1, 2, 3]);
  });
  test("task items", () => {
    const [list] = parseMarkdown("- [ ] open\n- [x] done");
    if (list?.t !== "list") throw new Error("list");
    expect(list.items.map((i) => i.checked)).toEqual([false, true]);
    expect(list.items[1]?.inline).toEqual([text("done")]);
  });
  test("blockquote", () => {
    expect(parseMarkdown("> hi\n> there")).toEqual([
      { t: "quote", children: [{ t: "paragraph", inline: [text("hi there")] }] },
    ]);
  });
  test("fenced code with a language, and tilde fences", () => {
    expect(parseMarkdown("```ts\nlet a = 1;\n\n# no\n```")).toEqual([
      { t: "code", lang: "ts", text: "let a = 1;\n\n# no" },
    ]);
    expect(parseMarkdown("~~~\nx\n~~~")).toEqual([{ t: "code", lang: "", text: "x" }]);
  });
  test("horizontal rules", () => {
    expect(parseMarkdown("a\n\n---\n\n***")).toEqual([
      { t: "paragraph", inline: [text("a")] },
      { t: "rule" },
      { t: "rule" },
    ]);
  });
  test("tables with inline marks", () => {
    const [table] = parseMarkdown("| A | B |\n|---|---|\n| **x** | y |\n| 1 | 2 |");
    if (table?.t !== "table") throw new Error("table");
    expect(table.head).toEqual([[text("A")], [text("B")]]);
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0]?.[0]).toEqual([{ t: "strong", children: [text("x")] }]);
  });
  test("front matter is skipped", () => {
    expect(parseMarkdown("---\ntitle: x\n---\n# Hi")).toEqual([
      { t: "heading", level: 1, inline: [text("Hi")] },
    ]);
  });
  test("a rule later in the text is not front matter", () => {
    expect(parseMarkdown("a\n---\nb").map((b) => b.t)).toEqual(["paragraph", "rule", "paragraph"]);
  });
});

describe("inline", () => {
  test("bold, emphasis, strike and code", () => {
    expect(parseInline("**a** __b__ *c* _d_ ~~e~~ `f`")).toEqual([
      { t: "strong", children: [text("a")] },
      text(" "),
      { t: "strong", children: [text("b")] },
      text(" "),
      { t: "em", children: [text("c")] },
      text(" "),
      { t: "em", children: [text("d")] },
      text(" "),
      { t: "del", children: [text("e")] },
      text(" "),
      { t: "code", text: "f" },
    ]);
  });
  test("underscores inside words stay text", () => {
    expect(parseInline("snake_case_name")).toEqual([text("snake_case_name")]);
  });
  test("links, autolinks and images", () => {
    expect(parseInline("[hi](https://a.b/c) <https://x.y> ![cat](pics/cat.png)")).toEqual([
      { t: "link", href: "https://a.b/c", children: [text("hi")] },
      text(" "),
      { t: "link", href: "https://x.y", children: [text("https://x.y")] },
      text(" "),
      { t: "image", alt: "cat", src: "pics/cat.png" },
    ]);
  });
  test("hard line breaks", () => {
    expect(parseInline("a  \nb")).toEqual([text("a"), { t: "br" }, text("b")]);
    expect(parseInline("a\\\nb")).toEqual([text("a"), { t: "br" }, text("b")]);
  });
});

describe("safety", () => {
  test("raw HTML stays text", () => {
    expect(parseMarkdown("<script>alert(1)</script> <b>x</b>")).toEqual([
      { t: "paragraph", inline: [text("<script>alert(1)</script> <b>x</b>")] },
    ]);
  });
  test("an inline comment stays text", () => {
    expect(parseInline("a <!-- x --> b")).toEqual([text("a <!-- x --> b")]);
  });
  test("a line with only a comment is dropped", () => {
    expect(parseMarkdown("<!-- note -->\ntext")).toEqual([{ t: "paragraph", inline: [text("text")] }]);
  });
  test("safeExternal accepts only http, https and mailto", () => {
    expect(safeExternal("https://a.b")).toBe(true);
    expect(safeExternal("http://a.b")).toBe(true);
    expect(safeExternal("mailto:a@b.c")).toBe(true);
    expect(safeExternal("javascript:alert(1)")).toBe(false);
    expect(safeExternal(" JavaScript:alert(1)")).toBe(false);
    expect(safeExternal("data:text/html,x")).toBe(false);
    expect(safeExternal("notes/a.md")).toBe(false);
  });
});

describe("speed", () => {
  test.each([
    ["*a ", "stars"],
    ["[a ", "brackets"],
    ["_a ", "underscores"],
    ["~~a ", "tildes"],
    ["`a ", "backticks"],
    ["[a](b ", "targets"],
  ])("a 100 KB paragraph of %j parses in under 300 ms (%s)", (unit) => {
    const text = unit.repeat(Math.ceil(100_000 / unit.length));
    const start = performance.now();
    parseInline(text);
    expect(performance.now() - start).toBeLessThan(300);
  });
});
