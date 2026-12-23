import { parseInline, type MdInline } from "./markdown-inline.ts";

export type { MdInline } from "./markdown-inline.ts";

export interface MdItem {
  readonly checked: boolean | null;
  readonly inline: readonly MdInline[];
  readonly sub: MdList | null;
}
export interface MdList {
  readonly t: "list";
  readonly ordered: boolean;
  // The number of the first item: a list goes on after a piece of code between two steps.
  readonly start: number;
  readonly items: readonly MdItem[];
}
export type MdBlock =
  | { readonly t: "heading"; readonly level: number; readonly inline: readonly MdInline[] }
  | { readonly t: "paragraph"; readonly inline: readonly MdInline[] }
  | MdList
  | { readonly t: "quote"; readonly children: readonly MdBlock[] }
  | { readonly t: "code"; readonly lang: string; readonly text: string }
  | { readonly t: "rule" }
  | {
      readonly t: "table";
      readonly head: readonly (readonly MdInline[])[];
      readonly rows: readonly (readonly (readonly MdInline[])[])[];
    };

const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

// True only for an absolute http, https or mailto address. Everything else is not a safe link.
export function safeExternal(href: string): boolean {
  try {
    return SAFE_PROTOCOLS.has(new URL(href).protocol);
  } catch {
    return false;
  }
}

const COMMENT = /^\s*<!--.*-->\s*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const SEPARATOR = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

function splitRow(line: string): string[] {
  const cells = line
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "")
    .split(/(?<!\\)\|/);
  return cells.map((cell) => cell.trim().replaceAll("\\|", "|"));
}

function isTableStart(lines: readonly string[], i: number): boolean {
  const next = lines[i + 1];
  return (lines[i] ?? "").includes("|") && next !== undefined && next.includes("-") && SEPARATOR.test(next);
}

function startsBlock(lines: readonly string[], i: number): boolean {
  const line = lines[i] ?? "";
  return (
    FENCE.test(line) ||
    HEADING.test(line) ||
    RULE.test(line) ||
    ITEM.test(line) ||
    /^ {0,3}>/.test(line) ||
    COMMENT.test(line) ||
    isTableStart(lines, i)
  );
}

function makeItem(text: string): Omit<MdItem, "sub"> {
  const task = /^\[([ xX])\]\s+(.*)$/.exec(text);
  return task === null
    ? { checked: null, inline: parseInline(text) }
    : { checked: task[1] !== " ", inline: parseInline(task[2] ?? "") };
}

const numberOf = (mark = ""): number => (/\d/.test(mark) ? Number.parseInt(mark, 10) : 1);

// Reads a list that starts at `start`. Items indented by 2 or more spaces go into the sub list of the item above.
function readList(lines: readonly string[], start: number): { block: MdList; next: number } {
  const first = ITEM.exec(lines[start] ?? "");
  const ordered = /\d/.test(first?.[2] ?? "");
  const tops: { text: string; subs: { ordered: boolean; start: number; texts: string[] }[] }[] = [];
  let i = start;
  while (i < lines.length) {
    let line = lines[i] ?? "";
    if (line.trim() === "") {
      const ahead = lines[i + 1] ?? "";
      if (!ITEM.test(ahead) || RULE.test(ahead)) break;
      i++;
      line = ahead;
    }
    const m = ITEM.exec(line);
    const last = tops[tops.length - 1];
    if (m !== null && !RULE.test(line)) {
      const indent = (m[1] ?? "").length;
      if (indent >= 2 && last !== undefined) {
        const isOrdered = /\d/.test(m[2] ?? "");
        const sub = last.subs[0] ?? { ordered: isOrdered, start: numberOf(m[2]), texts: [] };
        if (last.subs.length === 0) last.subs.push(sub);
        sub.texts.push(m[3] ?? "");
      } else if (/\d/.test(m[2] ?? "") !== ordered) break;
      else tops.push({ text: m[3] ?? "", subs: [] });
    } else if (last !== undefined && /^\s{2,}\S/.test(line) && !startsBlock(lines, i)) {
      const target = last.subs[0]?.texts;
      if (target !== undefined)
        target[target.length - 1] = `${target[target.length - 1] ?? ""}\n${line.trim()}`;
      else last.text += "\n" + line.trim();
    } else break;
    i++;
  }
  const items = tops.map((top): MdItem => {
    const sub = top.subs[0];
    const subList: MdList | null =
      sub === undefined
        ? null
        : {
            t: "list",
            ordered: sub.ordered,
            start: sub.start,
            items: sub.texts.map((x) => ({ ...makeItem(x), sub: null })),
          };
    return { ...makeItem(top.text), sub: subList };
  });
  return { block: { t: "list", ordered, start: numberOf(first?.[2]), items }, next: i };
}

function stripFrontMatter(lines: string[]): string[] {
  if (lines[0]?.trimEnd() !== "---") return lines;
  const end = lines.findIndex((line, i) => i > 0 && line.trimEnd() === "---");
  return end === -1 ? lines : lines.slice(end + 1);
}

function parseLines(lines: readonly string[]): MdBlock[] {
  const blocks: MdBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const fence = FENCE.exec(line);
    const heading = HEADING.exec(line);
    if (line.trim() === "" || COMMENT.test(line)) {
      i++;
    } else if (fence !== null) {
      const mark = fence[1] ?? "```";
      const body: string[] = [];
      i++;
      while (
        i < lines.length &&
        !new RegExp(`^ {0,3}${mark.startsWith("`") ? "`" : "~"}{${mark.length},}\\s*$`).test(lines[i] ?? "")
      ) {
        body.push(lines[i] ?? "");
        i++;
      }
      i++;
      blocks.push({ t: "code", lang: fence[2] ?? "", text: body.join("\n") });
    } else if (heading !== null) {
      blocks.push({ t: "heading", level: (heading[1] ?? "#").length, inline: parseInline(heading[2] ?? "") });
      i++;
    } else if (RULE.test(line)) {
      blocks.push({ t: "rule" });
      i++;
    } else if (/^ {0,3}>/.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length && /^ {0,3}>/.test(lines[i] ?? "")) {
        quoted.push((lines[i] ?? "").replace(/^ {0,3}> ?/, ""));
        i++;
      }
      blocks.push({ t: "quote", children: parseLines(quoted) });
    } else if (isTableStart(lines, i)) {
      const head = splitRow(line).map(parseInline);
      const rows: MdInline[][][] = [];
      i += 2;
      while (i < lines.length && (lines[i] ?? "").trim() !== "" && (lines[i] ?? "").includes("|")) {
        rows.push(splitRow(lines[i] ?? "").map(parseInline));
        i++;
      }
      blocks.push({ t: "table", head, rows });
    } else if (ITEM.test(line)) {
      const { block, next } = readList(lines, i);
      blocks.push(block);
      i = next;
    } else {
      const para = [line.trimStart()];
      i++;
      while (i < lines.length && (lines[i] ?? "").trim() !== "" && !startsBlock(lines, i)) {
        para.push((lines[i] ?? "").trimStart());
        i++;
      }
      blocks.push({ t: "paragraph", inline: parseInline(para.join("\n").trimEnd()) });
    }
  }
  return blocks;
}

export function parseMarkdown(text: string): MdBlock[] {
  return parseLines(stripFrontMatter(text.replaceAll("\r\n", "\n").replaceAll("\r", "\n").split("\n")));
}
