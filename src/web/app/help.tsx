import type { ReactNode } from "react";
import { helpTitles } from "./help-messages.ts";
import { useT } from "./i18n/index.ts";
import { Link } from "./router.tsx";
import { Icon } from "./ui/Icon.tsx";

// The help pages, each named by the question that it answers, in the order of the list.
export const helpTopics = [
  "agent",
  "folder",
  "good",
  "phone",
  "backups",
  "red",
  "ai",
  "level",
  "privacy",
] as const;
export type HelpTopic = (typeof helpTopics)[number];

export const helpPath = (topic: HelpTopic): string => `/help/${topic}`;

// A quiet link to one help page, for a screen where a person may be lost.
export function HelpLink({ topic }: { readonly topic: HelpTopic }): ReactNode {
  const t = useT(helpTitles);
  return (
    <Link to={helpPath(topic)} className="help-link">
      <Icon name="help" size={20} />
      <span>{t(topic)}</span>
    </Link>
  );
}
