import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { samplePdf, sampleXlsx } from "../../../../../src/server/features/agents/sample-files.ts";

const latin1 = (bytes: Uint8Array): string => new TextDecoder("latin1").decode(bytes);

test("the PDF has the marks, and every xref offset points at an object", () => {
  const text = latin1(samplePdf("Title (one)", ["Line \\ two", "Caf\u00e9 \u2014 end"]));
  expect(text.startsWith("%PDF-1.4")).toBe(true);
  expect(text.endsWith("%%EOF")).toBe(true);
  const table = /xref\n0 (\d+)\n([\s\S]*?)trailer/.exec(text);
  expect(table).not.toBeNull();
  const entries = (table?.[2] ?? "").trim().split("\n").slice(1);
  expect(entries.length).toBe(Number(table?.[1]) - 1);
  entries.forEach((entry, index) => {
    const offset = Number(entry.slice(0, 10));
    expect(text.slice(offset).startsWith(`${index + 1} 0 obj`)).toBe(true);
  });
  const start = Number(/startxref\n(\d+)/.exec(text)?.[1]);
  expect(text.slice(start).startsWith("xref")).toBe(true);
  expect(text).toContain("(Title \\(one\\)) Tj");
  expect(text).toContain("(Line \\\\ two)");
  expect(text).toContain("(Caf\u00e9 ? end)");
});

// The names in the central directory, read by hand.
function entryNames(bytes: Uint8Array): string[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const names: string[] = [];
  for (let i = 0; i < count; i += 1) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const length = view.getUint16(at + 28, true);
    names.push(new TextDecoder().decode(bytes.slice(at + 46, at + 46 + length)));
    at += 46 + length;
  }
  return names;
}

test("the XLSX is a ZIP with the five parts", () => {
  const bytes = sampleXlsx("Marks", [
    ["Name", "Mark"],
    ["Ana & Leo <3", 8.5],
  ]);
  expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
  expect(entryNames(bytes)).toEqual([
    "[Content_Types].xml",
    "_rels/.rels",
    "xl/workbook.xml",
    "xl/_rels/workbook.xml.rels",
    "xl/worksheets/sheet1.xml",
  ]);
  expect(new TextDecoder().decode(bytes)).toContain("Ana &amp; Leo &lt;3");
});

test("the system unzip accepts the XLSX", async () => {
  const unzip = Bun.which("unzip");
  if (unzip === null) return;
  const folder = await mkdtemp(join(tmpdir(), "agenthub-xlsx-"));
  try {
    const file = join(folder, "sample.xlsx");
    await writeFile(file, sampleXlsx("Sheet", [["a", 1]]));
    const run = Bun.spawn([unzip, "-t", file], { stdout: "pipe", stderr: "pipe" });
    expect(await run.exited).toBe(0);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
