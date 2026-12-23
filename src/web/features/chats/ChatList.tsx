import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Agent } from "../../../shared/agents.ts";
import type { ChatSummary } from "../../../shared/chats.ts";
import type { AgentViewProps } from "../../app/feature.ts";
import { useT } from "../../app/i18n/index.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { Link, useRouter } from "../../app/router.tsx";
import { Button, Icon, Loading } from "../../app/ui/index.ts";
import { activityText } from "../agents/index.tsx";
import { useChatList } from "./data.ts";
import { manyChats, useFound } from "./search.ts";
import { messages } from "./messages.ts";
import { chatPath } from "./paths.ts";

function Row({ chat, current }: { readonly chat: ChatSummary; readonly current: boolean }): ReactNode {
  const t = useT(messages);
  const { language } = usePreferences();
  const words = { today: t("today"), yesterday: t("yesterday") };
  const line =
    chat.state === "working"
      ? t("working")
      : chat.state === "needs-you"
        ? t("needsYou")
        : chat.state === "failed" && chat.unread
          ? t("couldNotFinish")
          : activityText(chat.lastActivityAt, new Date(), language, words);
  const marked = chat.unread || chat.state === "needs-you";
  return (
    <li>
      <Link
        to={chatPath(chat.agentId, chat.id)}
        className={marked ? "chats-list__row chats-list__row--unread press" : "chats-list__row press"}
        {...(current ? { "aria-current": "page" as const } : {})}
      >
        <span className="chats-list__words">
          <span className="chats-list__title">{chat.title}</span>
          <span className="chats-list__line" data-state={chat.state}>
            {chat.state === "working" && <span className="chats-pulse" aria-hidden="true" />}
            {line}
          </span>
        </span>
        {marked && <span className="chats-list__dot" role="img" aria-label={t("unread")} />}
      </Link>
    </li>
  );
}

// Marks a list that has more below what shows, so the style sheet fades its last lines.
function useMoreBelow(count: number): (element: HTMLUListElement | null) => void {
  const list = useRef<HTMLUListElement | null>(null);
  useEffect(() => {
    const element = list.current;
    if (element === null) return;
    const mark = (): void => {
      const more = element.scrollHeight - element.scrollTop - element.clientHeight > 1;
      element.toggleAttribute("data-more", more);
    };
    mark();
    const watch = new ResizeObserver(mark);
    watch.observe(element);
    element.addEventListener("scroll", mark, { passive: true });
    return () => {
      watch.disconnect();
      element.removeEventListener("scroll", mark);
    };
  }, [count]);
  return (element) => {
    list.current = element;
  };
}

// On a phone the list goes away when a chat opens. The search is still there on the way back.
const lastWords = new Map<string, string>();

// The chats of one agent, the newest first, with a button for a new one.
export function ChatList({ agent }: { readonly agent: Agent }): ReactNode {
  const t = useT(messages);
  const { pathname, navigate } = useRouter();
  const { chats, failed, reload } = useChatList();
  const all = chats?.filter((chat) => chat.agentId === agent.id);
  const [words, setWords] = useState(lastWords.get(agent.id) ?? "");
  const searching = (all?.length ?? 0) >= manyChats && words.trim() !== "";
  const found = useFound(agent.id, searching ? words : "");
  const own = searching ? all?.filter((chat) => found.has(chat)) : all;
  const rows = useMoreBelow(own?.length ?? 0);
  return (
    <section className="chats-list" aria-label={t("chats")}>
      <Button
        variant="primary"
        icon="plus"
        agentColor={agent.color}
        className="chats-list__new"
        onClick={() => {
          navigate(chatPath(agent.id, "new"));
        }}
      >
        {t("newChat")}
      </Button>
      {all !== undefined && all.length >= manyChats && (
        <label className="chats-search">
          <Icon name="search" size={18} />
          <input
            type="search"
            aria-label={t("search")}
            placeholder={t("search")}
            value={words}
            onChange={(event) => {
              setWords(event.target.value);
              lastWords.set(agent.id, event.target.value);
            }}
          />
        </label>
      )}
      {own === undefined && !failed && <Loading what="chats" />}
      {own === undefined && failed && (
        <div className="chats-list__none">
          <p>{t("listError")}</p>
          <Button variant="secondary" size="sm" icon="refresh" onClick={reload}>
            {t("tryAgain")}
          </Button>
        </div>
      )}
      {own?.length === 0 &&
        (searching && found.busy && !found.failed ? (
          <Loading what="search" />
        ) : (
          <p className="chats-list__none" role="status">
            {!searching ? t("noChats") : found.failed ? t("searchError") : t("searchNone")}
          </p>
        ))}
      {own !== undefined && own.length > 0 && (
        <ul ref={rows} className="chats-list__rows">
          {own.map((chat) => (
            <Row key={chat.id} chat={chat} current={pathname === chatPath(agent.id, chat.id)} />
          ))}
        </ul>
      )}
    </section>
  );
}

// The list at the side of the agent page. On a phone the chat tab shows the list instead.
export function ChatSide({ agent }: AgentViewProps): ReactNode {
  return (
    <div className="chats-side">
      <ChatList agent={agent} />
    </div>
  );
}
