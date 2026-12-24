import type { ReactNode } from "react";
import { totalUnread } from "./agent-badges.ts";
import { useAgentBadges } from "./agents-context.tsx";
import { useT } from "./i18n/index.ts";
import { messages } from "./messages.ts";
import { Link } from "./router.tsx";
import { Icon } from "./ui/Icon.tsx";

// How many chats have news, beside a way back to the agents. Hidden at 0. `open`: the agent on the screen,
// whose own list shows its news.
export function HomeNews({ open }: { readonly open?: string }): ReactNode {
  const t = useT(messages);
  const count = totalUnread(useAgentBadges(), open);
  if (count <= 0) return null;
  return (
    <span className="home-news" role="img" aria-label={t("navCount", { count })}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

// A page that has not opened: a phone leaves the bar above out there, so it needs its own way back.
export function WithHome({ children }: { readonly children: ReactNode }): ReactNode {
  return (
    <div className="stack">
      <HomeLink />
      {children}
    </div>
  );
}

// The way back to the agents, at the top of a page that opens from the frame.
export function HomeLink(): ReactNode {
  const t = useT(messages);
  return (
    <Link to="/" className="page__back">
      <Icon name="chevron-left" size={18} />
      {t("home")}
      <HomeNews />
    </Link>
  );
}
