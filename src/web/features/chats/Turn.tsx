import { memo, useState, type ReactNode } from "react";
import { fileTypeOf, fileUrl } from "../../../shared/agent-files.ts";
import type { Agent } from "../../../shared/agents.ts";
import type { ChatMessage, FailureKind } from "../../../shared/chats.ts";
import { useT } from "../../app/i18n/index.ts";
import { skillLabel } from "../../app/names.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { markdownText } from "../../app/markdown-text.ts";
import { Link, useRouter } from "../../app/router.tsx";
import { AgentAvatar, Button, CopyButton, Icon, Markdown, useToast } from "../../app/ui/index.ts";
import type { EngineName } from "../../../shared/engine-port.ts";
import { agentAiPath, fileIcon, filePath, useShownName } from "../agents/index.tsx";
import { enginePath } from "../engines/index.tsx";
import { AskCard } from "./AskCard.tsx";
import { chatActions } from "./data.ts";
import { drafts } from "./drafts.ts";
import { messages } from "./messages.ts";
import { chatPath } from "./paths.ts";
import { untilText } from "./until.ts";
import { stepMessages } from "./steps-messages.ts";
import { stepWords } from "./steps.ts";
import { currentStep, fileName, pathInFolder, type Part, type TurnView } from "./view.ts";

type Key = keyof (typeof messages)["en"];

// A file as a chip that opens in the files view.
export function FileChip({ agent, path }: { readonly agent: Agent; readonly path: string }): ReactNode {
  const t = useT(messages);
  const { pathname } = useRouter();
  const file = fileName(path);
  const name = useShownName()(path);
  return (
    <Link
      to={filePath(agent, path)}
      from={pathname}
      className="chats-file press"
      aria-label={t("made", { name })}
    >
      {fileTypeOf(file) === "image" ? (
        <img className="chats-file__picture" src={fileUrl(agent.id, path)} alt="" loading="lazy" />
      ) : (
        <Icon name={fileIcon(file)} />
      )}
      <span className="chats-file__name">{name}</span>
    </Link>
  );
}

// What the person wrote, at the right.
export function Bubble({
  agent,
  message,
  note,
}: {
  readonly agent: Agent;
  readonly message: Pick<ChatMessage, "text" | "files" | "skill">;
  // A line under the message, such as why it waits.
  readonly note?: ReactNode;
}): ReactNode {
  return (
    <div className="chats-said">
      {(message.text.trim() !== "" || message.skill !== null) && (
        <div className="chats-said__bubble">
          {message.skill !== null && (
            <p className="chats-said__skill">
              <Icon name="sparkles" size={18} />
              {skillLabel(message.skill.name)}
            </p>
          )}
          {message.text.trim() !== "" && <p className="chats-said__text">{message.text}</p>}
        </div>
      )}
      {message.files.length > 0 && (
        <div className="chats-files">
          {message.files.map((path) => (
            <FileChip key={path} agent={agent} path={path} />
          ))}
        </div>
      )}
      {note !== undefined && <div className="chats-said__note">{note}</div>}
    </div>
  );
}

// What the agent does, in plain words, and the name of the file or the command as small text.
function StepText({ summary, folder }: { readonly summary: string; readonly folder: string }): ReactNode {
  const t = useT(stepMessages);
  const { key, detail } = stepWords(summary, folder);
  if (key === null) return detail;
  return (
    <>
      {t(key)}
      {detail !== "" && <span className="chats-steps__detail">{detail}</span>}
    </>
  );
}

function StepsLine({
  steps,
  folder,
}: {
  readonly steps: Extract<Part, { t: "steps" }>["steps"];
  readonly folder: string;
}): ReactNode {
  const t = useT(messages);
  return (
    <details className="chats-steps">
      <summary>
        <Icon name="chevron-right" size={16} />
        {steps.length === 1 ? t("oneStep") : t("steps", { count: steps.length })}
      </summary>
      <ul>
        {steps.map((step) => (
          <li key={step.id}>
            {step.t === "notice" ? step.text : <StepText summary={step.summary} folder={folder} />}
            {step.t === "step" && step.state === "failed" && (
              <span className="chats-steps__failed">{t("stepFailed")}</span>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

const failures: Readonly<Record<FailureKind, { title: Key; text: Key; fix: "ai" | "other-ai" | null }>> = {
  engine: { title: "failEngine", text: "failEngineText", fix: null },
  login: { title: "failLogin", text: "failLoginText", fix: "ai" },
  limit: { title: "failLimit", text: "failLimitText", fix: "other-ai" },
  credit: { title: "failCredit", text: "failCreditText", fix: "other-ai" },
  "no-engine": { title: "failNoEngine", text: "failNoEngineText", fix: "ai" },
  "folder-missing": { title: "failFolder", text: "failFolderText", fix: null },
  interrupted: { title: "failInterrupted", text: "failInterruptedText", fix: null },
  "no-answer": { title: "failNoAnswer", text: "failNoAnswerText", fix: null },
};

function RetryButton({ chatId, turnId }: { readonly chatId: string; readonly turnId: string }): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      icon="refresh"
      busy={busy}
      onClick={() => {
        setBusy(true);
        // The person may have picked another level for it.
        chatActions.retry(chatId, turnId, drafts().read(chatId).level).catch(() => {
          setBusy(false);
          toast.show("error", t("actionError"));
        });
      }}
    >
      {t("tryAgain")}
    </Button>
  );
}

// How a turn ended, when it did not end well. Only the last turn offers a new try.
function Ending({
  chatId,
  agent,
  engine,
  view,
}: {
  readonly chatId: string;
  readonly agent: Agent;
  readonly engine: EngineName | null;
  readonly view: TurnView;
}): ReactNode {
  const t = useT(messages);
  const { pathname } = useRouter();
  const { language } = usePreferences();
  const { turn, last, retried } = view;
  if (retried || (turn.state !== "failed" && turn.state !== "stopped")) return null;
  if (turn.state === "stopped" || turn.failure === null || !last) {
    return (
      <div className="chats-ending">
        <p>{turn.state === "stopped" ? t("youStopped") : t("notFinished")}</p>
        {last && <RetryButton chatId={chatId} turnId={turn.id} />}
      </div>
    );
  }
  const words = failures[turn.failure.kind];
  return (
    <section className="chats-card chats-card--problem" role="alert">
      <h3 className="chats-card__title">
        <Icon name="warning" />
        <span>{t(words.title)}</span>
      </h3>
      {turn.failure.until !== undefined && (
        <p>
          <strong>{untilText(turn.failure.until, new Date(), t, language)}</strong>
        </p>
      )}
      <p>{t(words.text)}</p>
      <div className="chats-card__actions chats-card__actions--stack">
        {words.fix === "other-ai" && (
          <Link
            to={agentAiPath(agent.id)}
            from={pathname}
            className="ui-button ui-button--primary ui-button--sm"
          >
            {t("otherAi")}
          </Link>
        )}
        {words.fix === "ai" && (
          <Link
            to={turn.failure.kind === "login" ? enginePath(engine ?? undefined) : enginePath()}
            className="ui-button ui-button--primary ui-button--sm"
          >
            {turn.failure.kind === "login" ? t("signInAgain") : t("chooseAi")}
          </Link>
        )}
        <RetryButton chatId={chatId} turnId={turn.id} />
      </div>
      {turn.failure.detail !== "" && (
        <details className="chats-steps">
          <summary>
            <Icon name="chevron-right" size={16} />
            {t("details")}
          </summary>
          <p className="chats-card__detail">{turn.failure.detail}</p>
        </details>
      )}
    </section>
  );
}

// One turn: what the person said, and what the agent did and answered. Older turns never change, so
// they draw once.
export const Turn = memo(function Turn({
  chatId,
  agent,
  engine,
  view,
}: {
  readonly chatId: string;
  readonly agent: Agent;
  // The AI that ran the chat last.
  readonly engine: EngineName | null;
  readonly view: TurnView;
}): ReactNode {
  const t = useT(messages);
  const say = useT(stepMessages);
  const { turn, parts } = view;
  const running = turn.state === "running";
  const step = currentStep(turn);
  const doing = step === null ? null : stepWords(step, agent.folder);
  const waits = parts.some((part) => part.t === "ask" && part.ask.outcome === null);
  // The answer as the person may paste it elsewhere, without the marks of Markdown.
  const said = markdownText(parts.flatMap((part) => (part.t === "text" ? [part.text] : [])).join("\n\n"));
  const ending = !view.retried && (turn.state === "failed" || turn.state === "stopped");
  return (
    <article className="chats-turn">
      {view.messages.map((message) => (
        <Bubble key={message.id} agent={agent} message={message} />
      ))}
      {(parts.length > 0 || running || ending || turn.files.length > 0) && (
        <div className="chats-answer">
          <AgentAvatar color={agent.color} icon={agent.icon} size={32} />
          <div className="chats-answer__body">
            {parts.map((part) => {
              if (part.t === "steps")
                return <StepsLine key={part.id} steps={part.steps} folder={agent.folder} />;
              if (part.t === "ask")
                return <AskCard key={part.id} chatId={chatId} agent={agent} ask={part.ask} />;
              return (
                <Markdown
                  key={part.id}
                  text={part.text}
                  resolveLink={(href) => {
                    const path = pathInFolder(agent.folder, href);
                    return path === null
                      ? null
                      : { href: filePath(agent, path), external: false, from: chatPath(agent.id, chatId) };
                  }}
                  resolveImage={(src) => {
                    const path = pathInFolder(agent.folder, src);
                    return path === null ? null : fileUrl(agent.id, path);
                  }}
                />
              );
            })}
            {turn.files.length > 0 && (
              <div className="chats-files">
                {turn.files.map((path) => (
                  <FileChip key={path} agent={agent} path={path} />
                ))}
              </div>
            )}
            {turn.state !== "failed" && !running && said !== "" && (
              <div className="chats-answer__copy">
                <CopyButton quiet text={said} label={t("copyAnswer")} />
              </div>
            )}
            {running && !waits && (
              <p className="chats-working">
                <span className="chats-pulse" aria-hidden="true" />
                {doing === null ? t("working") : doing.key === null ? doing.detail : say(doing.key)}
              </p>
            )}
            <Ending chatId={chatId} agent={agent} engine={engine} view={view} />
          </div>
        </div>
      )}
    </article>
  );
}, sameTurn);

function sameTurn(
  before: { readonly agent: Agent; readonly view: TurnView },
  after: { readonly agent: Agent; readonly view: TurnView },
): boolean {
  return (
    before.agent === after.agent &&
    before.view.turn === after.view.turn &&
    before.view.last === after.view.last &&
    before.view.retried === after.view.retried
  );
}
