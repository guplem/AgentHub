import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Agent } from "../../../shared/agents.ts";
import { summaryOf } from "../../../shared/chat-changes.ts";
import type { Chat } from "../../../shared/chats.ts";
import { useConnected } from "../../app/events.tsx";
import type { AgentViewProps } from "../../app/feature.ts";
import { useT } from "../../app/i18n/index.ts";
import { useRouter } from "../../app/router.tsx";
import { AgentAvatar, Button, EmptyState, Icon, Spinner, useToast } from "../../app/ui/index.ts";
import { Composer, type Outgoing } from "./Composer.tsx";
import { chatActions, dropMessages, retryMessage, sendMessage, useChat, useOutbox } from "./data.ts";
import { newChatDraft } from "./drafts.ts";
import { RoomHeader } from "./Header.tsx";
import { messages } from "./messages.ts";
import type { OutEntry } from "./outbox.ts";
import { chatPath } from "./paths.ts";
import { Bubble, Turn } from "./Turn.tsx";
import { messageIds, turnViews } from "./view.ts";

type RoomProps = Pick<AgentViewProps, "agent" | "layout">;

function send(agent: Agent, chatId: string, isNew: boolean, { text, files, skill }: Outgoing): void {
  sendMessage({
    id: crypto.randomUUID(),
    chatId,
    newChatFor: isNew ? agent.id : null,
    text,
    files,
    skill,
    at: Date.now(),
  });
}

// On a phone the conversation covers the screen. When the keyboard opens, it covers what is left.
function useKeyboardRoom(): (element: HTMLElement | null) => void {
  const room = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (view === null) return;
    const fit = (): void => {
      // A person who zooms in to read keeps the whole conversation.
      if (view.scale > 1.01) return;
      room.current?.style.setProperty("--chats-height", `${String(view.height)}px`);
      room.current?.style.setProperty("--chats-top", `${String(view.offsetTop)}px`);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, []);
  return (element) => {
    room.current = element;
  };
}

const explainAfterMs = 6000;

// The shell says that the computer is out of reach, but the conversation covers it on a phone.
function Offline(): ReactNode {
  const t = useT(messages);
  const connected = useConnected();
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (connected) {
      setLong(false);
      return;
    }
    const timer = setTimeout(() => {
      setLong(true);
    }, explainAfterMs);
    return () => {
      clearTimeout(timer);
    };
  }, [connected]);
  if (connected || !long) return null;
  return (
    <p className="chats-offline" role="status">
      <Icon name="wifi-off" size={18} />
      {t("offline")}
    </p>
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
  const remove = (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => {
        dropMessages(new Set([message.id]));
      }}
    >
      {t("remove")}
    </Button>
  );
  const note =
    state === "waiting" ? (
      <>
        <p>{t("waiting")}</p>
        {remove}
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
            dropMessages(new Set([message.id]));
            send(agent, id, true, message);
            navigate(chatPath(agent.id, id), { replace: true });
          }}
        >
          {t(gone ? "sendInNew" : "tryAgain")}
        </Button>
        {remove}
      </>
    ) : undefined;
  return <Bubble agent={agent} message={message} {...(note === undefined ? {} : { note })} />;
}

// The conversation, which stays at its end while the person reads there.
function Conversation({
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
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const running = chat?.turns.at(-1)?.state === "running";
  const atEnd = useRef(true);
  const [away, setAway] = useState(false);
  const views = useMemo(() => (chat === undefined ? [] : turnViews(chat)), [chat]);

  const toEnd = (): void => {
    const element = scroller.current;
    if (element !== null) element.scrollTop = element.scrollHeight;
  };
  useLayoutEffect(() => {
    toEnd();
    const inside = content.current;
    const outside = scroller.current;
    if (inside === null || outside === null) return;
    // New text, a picture that loads, a keyboard that opens: each changes a height.
    const watch = new ResizeObserver(() => {
      if (atEnd.current) toEnd();
    });
    watch.observe(inside);
    watch.observe(outside);
    return () => {
      watch.disconnect();
    };
  }, []);
  // The person's own message always comes into view.
  const own = unsent.length;
  useLayoutEffect(() => {
    if (own === 0) return;
    atEnd.current = true;
    toEnd();
  }, [own]);

  return (
    <div className="chats-scroll">
      <div
        ref={scroller}
        className="chats-scroll__area"
        tabIndex={-1}
        onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          atEnd.current = scrollHeight - scrollTop - clientHeight < 80;
          setAway(!atEnd.current);
        }}
      >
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
          {chat?.queue.map((message) => (
            <Bubble
              key={message.id}
              agent={agent}
              message={message}
              note={<p>{t(running ? "queued" : "queuedAfter")}</p>}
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

// Tells a screen reader how the chat goes, in one short line instead of every word that streams in.
function Spoken({ chat }: { readonly chat: Chat | undefined }): ReactNode {
  const t = useT(messages);
  // An answer that was already there when the chat opened is not news.
  const [first, setFirst] = useState<string | null>(null);
  const state = chat === undefined ? null : `${String(chat.turns.length)}:${summaryOf(chat).state}`;
  useEffect(() => {
    if (state !== null) setFirst((before) => before ?? state);
  }, [state]);
  const words = {
    working: "working",
    "needs-you": "needsYou",
    failed: "couldNotFinish",
    idle: "answered",
  } as const;
  const now = chat === undefined ? "idle" : summaryOf(chat).state;
  const old = state === first && (now === "idle" || now === "failed");
  const quiet = chat === undefined || old || chat.turns.at(-1)?.state === "stopped";
  return (
    <p className="chats-spoken" role="status">
      {quiet ? "" : t(words[now])}
    </p>
  );
}

// Marks the news of a chat as seen while the person looks at it.
function useSeen(chat: Chat | undefined): void {
  const [visible, setVisible] = useState(() => document.visibilityState === "visible");
  const connected = useConnected();
  useEffect(() => {
    const look = (): void => {
      setVisible(document.visibilityState === "visible");
    };
    document.addEventListener("visibilitychange", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
    };
  }, []);
  const id = chat?.id;
  const news = chat?.news ?? 0;
  const fresh = chat !== undefined && chat.news > chat.seen;
  useEffect(() => {
    if (id !== undefined && fresh && visible && connected) chatActions.seen(id, news).catch(() => undefined);
  }, [id, news, fresh, visible, connected]);
}

// One conversation.
export function ChatRoom({ agent, layout, id }: RoomProps & { readonly id: string }): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const { navigate } = useRouter();
  const room = useKeyboardRoom();
  const { chat, problem, reload } = useChat(id);
  const entries = useOutbox(id);
  useSeen(chat);

  const known = useMemo(() => (chat === undefined ? new Set<string>() : messageIds(chat)), [chat]);
  useEffect(() => {
    dropMessages(known);
  }, [known]);
  // A new chat exists only once its first message arrived.
  const arrived = entries.some((entry) => entry.state === "sent");
  useEffect(() => {
    if (arrived && chat === undefined) reload();
  }, [arrived, chat, reload]);

  const unsent = entries.filter((entry) => !known.has(entry.message.id));
  const last = chat?.turns.at(-1);
  const running = last?.state === "running";
  if (chat === undefined && problem !== null && entries.length === 0) {
    const gone = problem === "gone";
    return (
      <div ref={room} className="chats-room">
        <RoomHeader agentId={agent.id} chat={null} />
        <EmptyState
          icon={gone ? "message" : "wifi-off"}
          title={gone ? t("goneTitle") : t("loadError")}
          {...(gone ? { text: t("goneText") } : {})}
          actions={
            gone ? (
              <Button
                icon="plus"
                onClick={() => {
                  navigate(chatPath(agent.id, "new"));
                }}
              >
                {t("newChat")}
              </Button>
            ) : (
              <Button icon="refresh" onClick={reload}>
                {t("tryAgain")}
              </Button>
            )
          }
        />
      </div>
    );
  }
  return (
    <div ref={room} className="chats-room">
      <RoomHeader agentId={agent.id} chat={chat ?? null} />
      <Offline />
      <Conversation agent={agent} chat={chat} unsent={unsent} gone={problem === "gone"} />
      <Spoken chat={chat} />
      <Composer
        agent={agent}
        layout={layout}
        draftKey={id}
        running={running}
        autoFocus
        onSend={(message) => {
          send(agent, id, chat === undefined, message);
        }}
        onStop={() => {
          chatActions.stop(id).catch(() => {
            toast.show("error", t("actionError"));
          });
        }}
      />
    </div>
  );
}

// An empty chat. It gets its id with the first message.
export function NewRoom({ agent, layout }: RoomProps): ReactNode {
  const t = useT(messages);
  const { navigate } = useRouter();
  const room = useKeyboardRoom();
  const hasSkills = (layout?.skills.length ?? 0) > 0;
  return (
    <div ref={room} className="chats-room">
      <RoomHeader agentId={agent.id} chat={null} />
      <Offline />
      <div className="chats-hello">
        <AgentAvatar color={agent.color} icon={agent.icon} size={64} />
        <h3 className="chats-hello__title">{t("helloTitle")}</h3>
        <p>{t(hasSkills ? "helloText" : "helloPlain", { name: agent.name })}</p>
      </div>
      <Composer
        agent={agent}
        layout={layout}
        draftKey={newChatDraft(agent.id)}
        running={false}
        autoFocus
        onSend={(message) => {
          const id = crypto.randomUUID();
          send(agent, id, true, message);
          navigate(chatPath(agent.id, id), { replace: true });
        }}
        onStop={() => undefined}
      />
    </div>
  );
}
