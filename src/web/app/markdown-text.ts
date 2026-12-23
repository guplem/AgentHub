// An answer as plain text, for a message or a document of the person: no marks of Markdown, and the
// lists, the tables and the outside addresses still readable.
import type { MdInline } from "./markdown-inline.ts";
import { parseMarkdown, safeExternal, type MdBlock, type MdList } from "./markdown.ts";

function inlineText(nodes: readonly MdInline[]): string {
  return nodes
    .map((node): string => {
      switch (node.t) {
        case "text":
        case "code":
          return node.text;
        case "br":
          return "\n";
        case "image":
          return node.alt;
        case "link": {
          const words = inlineText(node.children);
          return safeExternal(node.href) && words !== node.href ? `${words} (${node.href})` : words;
        }
        case "strong":
        case "em":
        case "del":
          return inlineText(node.children);
      }
    })
    .join("");
}

const listText = (list: MdList, indent = ""): string =>
  list.items
    .map((item, index) => {
      const mark = list.ordered ? `${String(list.start + index)}.` : "-";
      const sub = item.sub === null ? "" : `\n${listText(item.sub, `${indent}  `)}`;
      return `${indent}${mark} ${inlineText(item.inline)}${sub}`;
    })
    .join("\n");

function blockText(block: MdBlock): string {
  switch (block.t) {
    case "heading":
    case "paragraph":
      return inlineText(block.inline);
    case "list":
      return listText(block);
    case "quote":
      return blocksText(block.children);
    case "code":
      return block.text;
    case "rule":
      return "";
    case "table":
      // Tabs, so a spreadsheet and a document take the cells apart.
      return [block.head, ...block.rows].map((row) => row.map(inlineText).join("\t")).join("\n");
  }
}

const blocksText = (blocks: readonly MdBlock[]): string =>
  blocks
    .map(blockText)
    .filter((text) => text !== "")
    .join("\n\n");

export const markdownText = (markdown: string): string => blocksText(parseMarkdown(markdown));
