import { useEffect, useState, type ReactNode } from "react";
import { fileTypeOf, fileUrl } from "../../../../shared/agent-files.ts";
import type { Agent, AgentLayout } from "../../../../shared/agents.ts";
import { useT } from "../../../app/i18n/index.ts";
import { useNoAnswer } from "../../../app/no-answer.ts";
import { Button, Icon, Loading, Markdown } from "../../../app/ui/index.ts";
import { ChangeButton } from "./change.tsx";
import { fileKind, filesPath, kindIcons, linkedPath, shownName } from "./logic.ts";
import { messages } from "./messages.ts";

type Text =
  { state: "loading" } | { state: "missing" } | { state: "failed" } | { state: "ready"; text: string };

// The text of a file of the agent, for the kinds the page shows as text.
function useFileText(url: string, wanted: boolean): Text & { readonly again: () => void } {
  const [text, setText] = useState<Text>({ state: "loading" });
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    setText({ state: "loading" });
    fetch(url)
      .then(async (response) => {
        if (!current) return;
        if (response.ok) setText({ state: "ready", text: await response.text() });
        else setText({ state: response.status === 404 ? "missing" : "failed" });
      })
      .catch(() => {
        if (current) setText({ state: "failed" });
      });
    return () => {
      current = false;
    };
  }, [url, wanted, round]);
  return {
    ...text,
    again: () => {
      setRound((before) => before + 1);
    },
  };
}

// One file of the agent: Markdown rendered, text as it is, pictures and PDF in the page, and a
// download for the rest. Every file can be downloaded.
export function FileView({
  agent,
  layout,
  path,
}: {
  readonly agent: Agent;
  readonly layout: AgentLayout;
  readonly path: string;
}): ReactNode {
  const t = useT(messages);
  const noAnswer = useNoAnswer();
  const name = path.split("/").at(-1) ?? path;
  const shown = shownName(path, layout);
  const type = fileTypeOf(name);
  const kind = fileKind({ name, kind: "file", type });
  const url = fileUrl(agent.id, path);
  const asText = type === "markdown" || type === "text" || type === "html";
  const text = useFileText(url, asText);

  let body: ReactNode;
  if (asText && text.state === "loading") body = <Loading what="file" />;
  else if (asText && text.state === "missing") body = <p className="page__note">{t("notFound")}</p>;
  else if (asText && text.state === "failed")
    body = (
      <div className="stack" role="alert">
        <p>{noAnswer}</p>
        <Button icon="refresh" onClick={text.again}>
          {t("tryAgain")}
        </Button>
      </div>
    );
  else if (type === "markdown" && text.state === "ready") {
    body = (
      <Markdown
        className="agent-files__doc"
        text={text.text}
        resolveLink={(href) => {
          const target = linkedPath(path, href);
          return target === null
            ? null
            : { href: filesPath(agent, { kind: "file", path: target }), external: false };
        }}
        resolveImage={(src) => {
          const target = linkedPath(path, src);
          return target === null ? null : fileUrl(agent.id, target);
        }}
      />
    );
  } else if (asText && text.state === "ready") {
    body = <pre className="agent-files__pre">{text.text}</pre>;
  } else if (type === "image") {
    body = <img className="agent-files__image" src={url} alt={name} />;
  } else if (type === "pdf") {
    body = (
      <>
        <iframe className="agent-files__pdf" src={url} title={name} />
        <p className="page__note">{t("pdfHint")}</p>
      </>
    );
  } else {
    body = (
      <div className="agent-files__none">
        <Icon name={kindIcons[kind]} size={40} />
        <p>{t("noPreview")}</p>
      </div>
    );
  }

  return (
    <article className="agent-files__view">
      <header className="agent-files__view-head">
        <h3 className="agent-files__view-name">{"t" in shown ? t(shown.t) : shown.name}</h3>
        <div className="agent-files__view-actions">
          <ChangeButton agent={agent} layout={layout} path={path} />
          {type === "pdf" && (
            <a
              className="ui-button ui-button--secondary ui-button--md"
              href={url}
              target="_blank"
              rel="noopener"
            >
              <Icon name="external-link" size={18} />
              <span className="ui-button__text">{t("openNew")}</span>
            </a>
          )}
          <a
            className={`ui-button ui-button--${kind === "sheet" || kind === "other" ? "primary" : "secondary"} ui-button--md`}
            href={fileUrl(agent.id, path, true)}
            download={name}
          >
            <Icon name="download" size={18} />
            <span className="ui-button__text">{t("download")}</span>
          </a>
        </div>
      </header>
      {body}
    </article>
  );
}
