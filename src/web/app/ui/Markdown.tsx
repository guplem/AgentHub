import type { ReactNode } from "react";
import { useT } from "../i18n/index.ts";
import {
  parseMarkdown,
  safeExternal,
  type MdBlock,
  type MdInline,
  type MdItem,
  type MdList,
} from "../markdown.ts";
import { Link } from "../router.tsx";
import { CopyButton } from "./CopyButton.tsx";
import { cx } from "./cx.ts";
import { messages } from "./messages.ts";

export interface MarkdownProps {
  readonly text: string;
  // Turns a path of the agent's folder into a link. Gives null when the path is not allowed. A link
  // that is not external opens inside the app, without loading the page again.
  // `from` is the page that the opened one goes back to.
  readonly resolveLink?: (href: string) => { href: string; external: boolean; from?: string } | null;
  // Turns an image path of the agent's folder into an address the page may load. Gives null when it is not allowed.
  readonly resolveImage?: (src: string) => string | null;
  readonly className?: string;
}

interface Hooks {
  readonly resolveLink: MarkdownProps["resolveLink"];
  readonly resolveImage: MarkdownProps["resolveImage"];
  readonly done: string;
  readonly todo: string;
}

function Inline({ nodes, hooks }: { readonly nodes: readonly MdInline[]; readonly hooks: Hooks }): ReactNode {
  return nodes.map((node, i): ReactNode => {
    switch (node.t) {
      case "text":
        return node.text;
      case "br":
        return <br key={i} />;
      case "code":
        return (
          <code key={i} className="ui-md__code">
            {node.text}
          </code>
        );
      case "strong":
        return (
          <strong key={i}>
            <Inline nodes={node.children} hooks={hooks} />
          </strong>
        );
      case "em":
        return (
          <em key={i}>
            <Inline nodes={node.children} hooks={hooks} />
          </em>
        );
      case "del":
        return (
          <del key={i}>
            <Inline nodes={node.children} hooks={hooks} />
          </del>
        );
      case "image": {
        const src = hooks.resolveImage?.(node.src) ?? null;
        return src === null ? (
          <span key={i}>[{node.alt}]</span>
        ) : (
          <img key={i} className="ui-md__image" src={src} alt={node.alt} loading="lazy" />
        );
      }
      case "link": {
        const inner = <Inline nodes={node.children} hooks={hooks} />;
        if (safeExternal(node.href)) {
          return (
            <a key={i} href={node.href} target="_blank" rel="noopener noreferrer">
              {inner}
            </a>
          );
        }
        const target = hooks.resolveLink?.(node.href) ?? null;
        if (target === null) return <span key={i}>{inner}</span>;
        return target.external ? (
          <a key={i} href={target.href} target="_blank" rel="noopener noreferrer">
            {inner}
          </a>
        ) : (
          <Link key={i} to={target.href} {...(target.from === undefined ? {} : { from: target.from })}>
            {inner}
          </Link>
        );
      }
    }
  });
}

function Item({ item, hooks }: { readonly item: MdItem; readonly hooks: Hooks }): ReactNode {
  return (
    <li className={cx(item.checked !== null && "ui-md__task")}>
      {item.checked !== null && (
        <input
          type="checkbox"
          disabled
          checked={item.checked}
          aria-label={item.checked ? hooks.done : hooks.todo}
        />
      )}
      <Inline nodes={item.inline} hooks={hooks} />
      {item.sub !== null && <List list={item.sub} hooks={hooks} />}
    </li>
  );
}

function List({ list, hooks }: { readonly list: MdList; readonly hooks: Hooks }): ReactNode {
  const Tag = list.ordered ? "ol" : "ul";
  return (
    <Tag className="ui-md__list" {...(list.start === 1 ? {} : { start: list.start })}>
      {list.items.map((item, i) => (
        <Item key={i} item={item} hooks={hooks} />
      ))}
    </Tag>
  );
}

function Block({ block, hooks }: { readonly block: MdBlock; readonly hooks: Hooks }): ReactNode {
  switch (block.t) {
    case "heading": {
      const Tag = `h${Math.min(block.level, 6)}` as "h1";
      return (
        <Tag className={`ui-md__h ui-md__h${block.level}`}>
          <Inline nodes={block.inline} hooks={hooks} />
        </Tag>
      );
    }
    case "paragraph":
      return (
        <p className="ui-md__p">
          <Inline nodes={block.inline} hooks={hooks} />
        </p>
      );
    case "list":
      return <List list={block} hooks={hooks} />;
    case "quote":
      return (
        <blockquote className="ui-md__quote">
          <Blocks blocks={block.children} hooks={hooks} />
        </blockquote>
      );
    case "code":
      return (
        <div className="ui-md__block">
          <pre className="ui-md__pre" tabIndex={0}>
            <code data-lang={block.lang === "" ? undefined : block.lang}>{block.text}</code>
          </pre>
          <CopyButton quiet text={block.text} />
        </div>
      );
    case "rule":
      return <hr className="ui-md__rule" />;
    case "table":
      return (
        <div className="ui-md__scroll" tabIndex={0}>
          <table className="ui-md__table">
            <thead>
              <tr>
                {block.head.map((cell, i) => (
                  <th key={i}>
                    <Inline nodes={cell} hooks={hooks} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, i) => (
                    <td key={i}>
                      <Inline nodes={cell} hooks={hooks} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

function Blocks({
  blocks,
  hooks,
}: {
  readonly blocks: readonly MdBlock[];
  readonly hooks: Hooks;
}): ReactNode {
  return blocks.map((block, i) => <Block key={i} block={block} hooks={hooks} />);
}

// Shows Markdown as React elements. Raw HTML in the text stays plain text.
export function Markdown({ text, resolveLink, resolveImage, className }: MarkdownProps): ReactNode {
  const t = useT(messages);
  const hooks: Hooks = { resolveLink, resolveImage, done: t("taskDone"), todo: t("taskTodo") };
  return (
    <div className={cx("ui-md", className)}>
      <Blocks blocks={parseMarkdown(text)} hooks={hooks} />
    </div>
  );
}
