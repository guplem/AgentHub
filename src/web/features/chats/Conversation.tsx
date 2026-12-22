import { useMemo, useState, type ReactNode } from "react";
import type { Agent } from "../../../shared/agents.ts";
import type { Chat, ChatMessage } from "../../../shared/chats.ts";
import { ApiRequestError } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { useRouter } from "../../app/router.tsx";
import { Button, Spinner, useToast } from "../../app/ui/index.ts";
import { chatActions, dropMessages, retryMessage, sendFromBox } from "./data.ts";
import { drafts, newChatDraft } from "./drafts.ts";
import { messages } from "./messages.ts";
import type { OutEntry } from "./outbox.ts";
import { chatPath } from "./paths.ts";
import { Bubble, Turn } from "./Turn.tsx";
import { useRest } from "./use-rest.ts";
import { turnViews, waitingAsk } from "./view.ts";

// The text goes to the box before the server hears of it, so an answer that gets lost loses no text.
function takeBack(chatId: string, message: ChatMessage): Promise<unknown> {
  const before = drafts().read(chatId);
  drafts().add(chatId, message);
  const after = drafts().read(chatId);
  return chatActions.takeBack(chatId, message.id).catch((error: unknown) => {
    // The server refused, so the message stays in the chat.
    if (error instanceof ApiRequestError && drafts().read(chatId) === after) drafts().keep(chatId, before);
    throw error;
  });
}

// A message that the agent has not heard yet: when it goes, and the way to take it back to the box.
function Queued({
  agent,
  chat,
  message,
  last,
}: {
  readonly agent: Agent;
  readonly chat: Chat;
  readonly message: ChatMessage;
  // The last one that waits holds the button that sends them all.
  readonly last: boolean;
}): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = (work: Promise<unknown>): void => {
    setBusy(true);
    work.catch((error: unknown) => {
      setBusy(false);
      const gone = error instanceof ApiRequestError && error.message === "not-now";
      toast.show(gone ? "info" : "error", t(gone ? "tookBackGone" : "actionError"));
    });
  };
  const state = chat.turns.at(-1)?.state;
  const when =
    state === "running"
      ? waitingAsk(chat) === null
        ? "queued"
        : "queuedAsk"
      : state === "stopped"
        ? "queuedStopped"
        : "queuedAfter";
  return (
    <Bubble
      agent={agent}
      message={message}
      note={
        <>
          <p>{t(when)}</p>
          <span className="chats-said__buttons">
            {state === "stopped" && last && (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  run(chatActions.sendWaiting(chat.id));
                }}
              >
                {t(chat.queue.length > 1 ? "sendAllNow" : "sendNow")}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                run(takeBack(chat.id, message));
              }}
            >
              {t("takeBack")}
            </Button>
          </span>
        </>
      }
    />
  );
}

// A message that is not in the chat yet, with why.
function Unsent({
  agent,
  entry,
  gone,
}: {
  readonly agent: Agent;
  readonly entry: OutEntry;
  // The chat was deleted, so the message can only start a new one.
  readonly gone: boolean;
}): ReactNode {
  const t = useT(messages);
  const { navigate } = useRouter();
  const { message, state } = entry;
  const drop = (): void => {
    dropMessages(new Set([message.id]));
  };
  const note =
    state === "waiting" ? (
      <>
        <p>{t("waiting")}</p>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            drop();
            // The first message of a chat that does not exist yet goes back to the box of a new one.
            const isNew = message.newChatFor !== null;
            drafts().add(isNew ? newChatDraft(agent.id) : message.chatId, message);
            if (isNew) navigate(chatPath(agent.id, "new"), { replace: true });
          }}
        >
          {t("takeBack")}
        </Button>
      </>
    ) : state === "refused" ? (
      <>
        <p>{t(gone ? "notSentGone" : "notSent")}</p>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            if (!gone) {
              retryMessage(message.id);
              return;
            }
            const id = crypto.randomUUID();
            drop();
            sendFromBox(agent.id, id, true, message);
            navigate(chatPath(agent.id, id), { replace: true });
          }}
        >
          {t(gone ? "sendInNew" : "tryAgain")}
        </Button>
        <Button size="sm" variant="ghost" onClick={drop}>
          {t("remove")}
        </Button>
      </>
    ) : undefined;
  return <Bubble agent={agent} message={message} {...(note === undefined ? {} : { note })} />;
}

// The conversation: the turns, then what waits.
export function Conversation({
  agent,
  chat,
  unsent,
  gone,
}: {
  readonly agent: Agent;
  readonly chat: Chat | undefined;
  readonly gone: boolean;
  readonly unsent: readonly OutEntry[];
}): ReactNode {
  const t = useT(messages);
  const card = chat === undefined ? null : (waitingAsk(chat)?.id ?? null);
  const { scroller, content, away, onScroll, toEnd } = useRest(card, unsent.length);
  const views = useMemo(() => (chat === undefined ? [] : turnViews(chat)), [chat]);
  return (
    <div className="chats-scroll">
      <div ref={scroller} className="chats-scroll__area" tabIndex={-1} onScroll={onScroll}>
        <div ref={content} className="chats-scroll__content">
          {chat === undefined && unsent.length === 0 && <Spinner />}
          {views.map((view) => (
            <Turn
              key={view.turn.id}
              chatId={chat?.id ?? ""}
              agent={agent}
              engine={chat?.engine ?? null}
              view={view}
            />
          ))}
          {chat?.queue.map((message, index) => (
            <Queued
              key={message.id}
              agent={agent}
              chat={chat}
              message={message}
              last={index === chat.queue.length - 1}
            />
          ))}
          {unsent.map((entry) => (
            <Unsent key={entry.message.id} agent={agent} entry={entry} gone={gone} />
          ))}
        </div>
      </div>
      {away && (
        <Button
          iconOnly
          className="chats-scroll__end"
          variant="secondary"
          size="sm"
          icon="arrow-down"
          label={t("toEnd")}
          onClick={toEnd}
        />
      )}
    </div>
  );
}
