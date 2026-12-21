import { expect, test } from "bun:test";
import { findLooseTexts } from "../../../scripts/lib/texts.ts";

const scan = (source: string): string[] => findLooseTexts("page.tsx", source).map((found) => found.text);

test("JSX text with letters is a loose text", () => {
  expect(scan("const a = <p>Hello there</p>;")).toEqual(["Hello there"]);
});

test("punctuation, numbers and spaces alone are fine", () => {
  expect(scan("const a = <p> · {count} / 3 </p>;")).toEqual([]);
});

test("a literal in a text attribute is a loose text", () => {
  expect(scan('const a = <input placeholder="Write here" aria-label="Message" />;')).toEqual([
    "Write here",
    "Message",
  ]);
  expect(scan("const a = <img alt={'A cat'} title={`Big cat`} />;")).toEqual(["A cat", "Big cat"]);
});

test("a literal string child in braces is a loose text", () => {
  expect(scan('const a = <p>{"Hello"}</p>;')).toEqual(["Hello"]);
});

test("texts from a catalogue, class names and other attributes are fine", () => {
  expect(
    scan('const a = <p className="home__title" id="x" role="status" data-kind="info">{t("title")}</p>;'),
  ).toEqual([]);
  expect(scan('const a = <img alt="" />;')).toEqual([]);
});

test("a text in a ternary or a logical expression is found", () => {
  expect(scan('const a = <p title={busy ? "Wait" : t("go")}>{ok && "Done"}</p>;')).toEqual(["Wait", "Done"]);
});

test("each finding has its line", () => {
  expect(findLooseTexts("page.tsx", "const a = (\n  <p>\n    Hi\n  </p>\n);")[0]?.line).toBe(3);
});

test("comparisons are code, not text", () => {
  expect(scan('const a = <p>{kind === "error" && <b />}{status !== "ready" ? t("a") : null}</p>;')).toEqual(
    [],
  );
});

test("a template with values is a loose text", () => {
  expect(scan("const a = <p title={`Hello ${name}`}>{`Hi ${name}, welcome`}</p>;")).toEqual([
    "Hello",
    "Hi , welcome",
  ]);
});
