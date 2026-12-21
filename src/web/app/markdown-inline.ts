// Inline Markdown: marks inside a line of text. HTML is never read: `<b>` stays text.
export type MdInline =
  | { readonly t: "text"; readonly text: string }
  | { readonly t: "code"; readonly text: string }
  | { readonly t: "br" }
  | { readonly t: "strong" | "em" | "del"; readonly children: readonly MdInline[] }
  | { readonly t: "link"; readonly href: string; readonly children: readonly MdInline[] }
  | { readonly t: "image"; readonly alt: string; readonly src: string };

const AUTOLINK = /<((?:https?:\/\/|mailto:)[^\s<>]+)>/y;
const TICKS = /`+/y;
const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/;

function isWord(ch: string | undefined): boolean {
  return ch !== undefined && WORD.test(ch);
}

// For each opener, the index of the bracket that closes it, or -1. One pass, so
// an unclosed opener never rescans the text.
function pairs(s: string, open: string, close: string): Int32Array {
  const match = new Int32Array(s.length).fill(-1);
  const stack: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "\\") i++;
    else if (ch === open) stack.push(i);
    else if (ch === close) {
      const from = stack.pop();
      if (from !== undefined) match[from] = i;
    }
  }
  return match;
}

// Reads `(url "title")` at `from`. Gives the url and the index after `)`.
function readTarget(s: string, from: number, parens: Int32Array): { url: string; end: number } | null {
  if (s[from] !== "(") return null;
  const i = parens[from] ?? -1;
  if (i === -1) return null;
  const inner = s.slice(from + 1, i).trim();
  const url = /^<([^>]*)>/.exec(inner)?.[1] ?? inner.split(/\s+/)[0] ?? "";
  return { url, end: i + 1 };
}

function findClose(s: string, marker: string, from: number): number {
  const single = marker.length === 1;
  for (let j = s.indexOf(marker, from); j !== -1; j = s.indexOf(marker, j + 1)) {
    if (s[j - 1] === "\\") continue;
    if (!single) return j;
    if (s[j - 1] === marker || s[j + 1] === marker) continue;
    if (marker === "_" && isWord(s[j + 1])) continue;
    if (SPACE.test(s[j - 1] ?? "")) continue;
    return j;
  }
  return -1;
}

export function parseInline(s: string): MdInline[] {
  const out: MdInline[] = [];
  let buf = "";
  const flush = (): void => {
    if (buf !== "") out.push({ t: "text", text: buf });
    buf = "";
  };
  // Per marker, the first start from which no closer exists: a later opener fails at once.
  const noCloser = new Map<string, number>();
  let brackets: Int32Array | undefined;
  let parens: Int32Array | undefined;
  const bracketAt = (open: number): number => (brackets ??= pairs(s, "[", "]"))[open] ?? -1;
  const parenAt = (): Int32Array => (parens ??= pairs(s, "(", ")"));
  const findCloseMemo = (from: number, marker: string): number => {
    if (from >= (noCloser.get(marker) ?? Infinity)) return -1;
    const found = findClose(s, marker, from);
    if (found === -1) noCloser.set(marker, from);
    return found;
  };
  let i = 0;
  while (i < s.length) {
    const ch = s[i] ?? "";
    if (ch === "\\" && s[i + 1] === "\n") {
      flush();
      out.push({ t: "br" });
      i += 2;
    } else if (ch === "\\" && /[!-/:-@[-`{-~]/.test(s[i + 1] ?? "")) {
      buf += s[i + 1] ?? "";
      i += 2;
    } else if (ch === "\n") {
      if (/ {2,}$/.test(buf)) {
        buf = buf.replace(/ +$/, "");
        flush();
        out.push({ t: "br" });
      } else buf += " ";
      i++;
    } else if (ch === "`") {
      TICKS.lastIndex = i;
      const run = TICKS.exec(s)?.[0] ?? "`";
      const from = i + run.length;
      const end = from >= (noCloser.get(run) ?? Infinity) ? -1 : s.indexOf(run, from);
      if (end === -1) noCloser.set(run, from);
      if (end === -1) {
        buf += run;
        i += run.length;
      } else {
        flush();
        out.push({ t: "code", text: s.slice(i + run.length, end).trim() });
        i = end + run.length;
      }
    } else if (ch === "!" && s[i + 1] === "[") {
      const close = bracketAt(i + 1);
      const target = close === -1 ? null : readTarget(s, close + 1, parenAt());
      if (close === -1 || target === null) {
        buf += ch;
        i++;
      } else {
        flush();
        out.push({ t: "image", alt: s.slice(i + 2, close), src: target.url });
        i = target.end;
      }
    } else if (ch === "[") {
      const close = bracketAt(i);
      const target = close === -1 ? null : readTarget(s, close + 1, parenAt());
      if (close === -1 || target === null) {
        buf += ch;
        i++;
      } else {
        flush();
        out.push({ t: "link", href: target.url, children: parseInline(s.slice(i + 1, close)) });
        i = target.end;
      }
    } else if (ch === "<") {
      AUTOLINK.lastIndex = i;
      const url = AUTOLINK.exec(s)?.[1];
      if (url === undefined) {
        buf += ch;
        i++;
      } else {
        flush();
        out.push({ t: "link", href: url, children: [{ t: "text", text: url }] });
        i += url.length + 2;
      }
    } else if (ch === "*" || ch === "_" || ch === "~") {
      const double = s[i + 1] === ch;
      const marker = double ? ch + ch : ch;
      const intraWord = ch === "_" && isWord(s[i - 1]);
      const close =
        intraWord || (ch === "~" && !double) || SPACE.test(s[i + marker.length] ?? " ")
          ? -1
          : findCloseMemo(i + marker.length + 1, marker);
      if (close === -1) {
        buf += marker;
        i += marker.length;
      } else {
        flush();
        const children = parseInline(s.slice(i + marker.length, close));
        const t = ch === "~" ? "del" : double ? "strong" : "em";
        out.push({ t, children });
        i = close + marker.length;
      }
    } else {
      buf += ch;
      i++;
    }
  }
  flush();
  return out;
}
