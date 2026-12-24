import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { summaryOf } from "../../../shared/chat-changes.ts";
import { directId } from "../../../shared/agents.ts";
import type { Chat } from "../../../shared/chats.ts";
import { levelOf } from "../../../shared/levels.ts";
import { useConnected } from "../../app/events.tsx";
import type { AgentViewProps } from "../../app/feature.ts";
import { useT } from "../../app/i18n/index.ts";
import { useSomebodyThere } from "../../app/somebody-there.ts";
import { Link, useRouter } from "../../app/router.tsx";
import { AgentAvatar, Button, EmptyState, Icon, useToast } from "../../app/ui/index.ts";
import { Composer } from "./Composer.tsx";
import { Conversation } from "./Conversation.tsx";
import { chatActions, dropMessages, sendFromBox, useChat, useOutbox } from "./data.ts";
import { drafts, newChatDraft, useDraft, type Draft } from "./drafts.ts";
import { RoomHeader } from "./Header.tsx";
import { messages } from "./messages.ts";
import { chatPath } from "./paths.ts";
import { answeredBy, messageIds, waitingAsk } from "./view.ts";

type RoomProps = Pick<AgentViewProps, "agent" | "layout">;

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

// Marks the news of a chat as seen while the person looks at it. A page that stays open with nobody
// there marks nothing, so the notification finds the person on another device.
function useSeen(chat: Chat | undefined): void {
  const there = useSomebodyThere();
  const connected = useConnected();
  const id = chat?.id;
  const news = chat?.news ?? 0;
  const fresh = chat !== undefined && chat.news > chat.seen;
  useEffect(() => {
    if (id !== undefined && fresh && there && connected) chatActions.seen(id, news).catch(() => undefined);
  }, [id, news, fresh, there, connected]);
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
  const ask = chat === undefined ? null : waitingAsk(chat);
  // Nothing waits for the person: no question, no problem, no message on its way.
  const calm = ask === null && last?.state !== "failed" && chat?.queue.length === 0 && unsent.length === 0;
  // A text answers the question that waits. Anything else is a message.
  const say = (message: Draft): void => {
    const askId = answeredBy(ask, message);
    if (askId === null) {
      sendFromBox(agent.id, id, chat === undefined, message);
      return;
    }
    chatActions
      .answer(id, askId, { answer: "answers", answers: [{ selected: [], other: message.text }] })
      .catch(() => {
        drafts().add(id, message);
        toast.show("error", t("actionError"));
      });
  };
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
        level={levelOf([
          ...(last?.messages ?? []),
          ...(chat?.queue ?? []),
          ...unsent.map((entry) => entry.message),
        ])}
        running={running}
        answers={ask?.t === "questions" && ask.questions.length === 1}
        showSkills={calm}
        autoFocus
        onSend={say}
        onStop={() =>
          chatActions.stop(id).catch(() => {
            toast.show("error", t("actionError"));
          })
        }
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
  const { prepared, skill } = useDraft(newChatDraft(agent.id));
  return (
    <div ref={room} className="chats-room">
      <RoomHeader agentId={agent.id} chat={null} />
      <Offline />
      <div className="chats-hello">
        <AgentAvatar color={agent.color} icon={agent.icon} size={64} />
        <h3 className="chats-hello__title">
          {prepared === "first" ? t("firstTitle", { name: agent.name }) : t("helloTitle")}
        </h3>
        {agent.id === directId && (
          <>
            <p>{t("directText")}</p>
            <Link to="/" className="ui-button ui-button--secondary ui-button--sm">
              {t("directToAgents")}
            </Link>
          </>
        )}
        {agent.id !== directId && (
          <p>
            {prepared === null
              ? t(hasSkills && skill === null ? "helloText" : "helloPlain", { name: agent.name })
              : t(({ first: "firstText", ready: "preparedText", open: "openText" } as const)[prepared])}
          </p>
        )}
      </div>
      <Composer
        agent={agent}
        layout={layout}
        draftKey={newChatDraft(agent.id)}
        level="normal"
        running={false}
        answers={false}
        showSkills
        autoFocus
        onSend={(message) => {
          const id = crypto.randomUUID();
          sendFromBox(agent.id, id, true, message);
          navigate(chatPath(agent.id, id), { replace: true });
        }}
        onStop={() => undefined}
      />
    </div>
  );
}
