// Inline Markdown: marks inside a line of text. HTML is never read: `<b>` stays text.
export type MdInline =
  | { readonly t: "text"; readonly text: string }
  | { readonly t: "code"; readonly text: string }
  | { readonly t: "br" }
  | { readonly t: "strong" | "em" | "del"; readonly children: readonly MdInline[] }
  | { readonly t: "link"; readonly href: string; readonly children: readonly MdInline[] }
  | { readonly t: "image"; readonly alt: string; readonly src: string };

const AUTOLINK = /^<((?:https?:\/\/|mailto:)[^\s<>]+)>/;
const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/;

function isWord(ch: string | undefined): boolean {
  return ch !== undefined && WORD.test(ch);
}

// Index of the `]` that closes the `[` at `open`, or -1.
function closeBracket(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const ch = s[i];
    if (ch === "\\") i++;
    else if (ch === "[") depth++;
    else if (ch === "]" && --depth === 0) return i;
  }
  return -1;
}

// Reads `(url "title")` at `from`. Gives the url and the index after `)`.
function readTarget(s: string, from: number): { url: string; end: number } | null {
  if (s[from] !== "(") return null;
  let depth = 0;
  for (let i = from; i < s.length; i++) {
    const ch = s[i];
    if (ch === "\\") i++;
    else if (ch === "(") depth++;
    else if (ch === ")" && --depth === 0) {
      const inner = s.slice(from + 1, i).trim();
      const url = /^<([^>]*)>/.exec(inner)?.[1] ?? inner.split(/\s+/)[0] ?? "";
      return { url, end: i + 1 };
    }
  }
  return null;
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
  let i = 0;
  while (i < s.length) {
    const ch = s[i] ?? "";
    const rest = s.slice(i);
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
      const run = /^`+/.exec(rest)?.[0] ?? "`";
      const end = s.indexOf(run, i + run.length);
      if (end === -1) {
        buf += run;
        i += run.length;
      } else {
        flush();
        out.push({ t: "code", text: s.slice(i + run.length, end).trim() });
        i = end + run.length;
      }
    } else if (ch === "!" && s[i + 1] === "[") {
      const close = closeBracket(s, i + 1);
      const target = close === -1 ? null : readTarget(s, close + 1);
      if (close === -1 || target === null) {
        buf += ch;
        i++;
      } else {
        flush();
        out.push({ t: "image", alt: s.slice(i + 2, close), src: target.url });
        i = target.end;
      }
    } else if (ch === "[") {
      const close = closeBracket(s, i);
      const target = close === -1 ? null : readTarget(s, close + 1);
      if (close === -1 || target === null) {
        buf += ch;
        i++;
      } else {
        flush();
        out.push({ t: "link", href: target.url, children: parseInline(s.slice(i + 1, close)) });
        i = target.end;
      }
    } else if (ch === "<") {
      const url = AUTOLINK.exec(rest)?.[1];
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
          : findClose(s, marker, i + marker.length + 1);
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
