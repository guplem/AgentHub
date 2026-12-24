import type { ReactNode } from "react";
import type { PageProps, WebFeature } from "../../app/feature.ts";
import { helpTitles } from "../../app/help-messages.ts";
import { helpPath, helpTopics } from "../../app/help.tsx";
import { HomeLink } from "../../app/HomeLink.tsx";
import { text, useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Icon } from "../../app/ui/index.ts";
import "./help.css";
import { messages } from "./messages.ts";
import { helpIcons, HelpPage } from "./pages.tsx";

export { HelpInPlace } from "./HelpInPlace.tsx";

function Topics(): ReactNode {
  const title = useT(helpTitles);
  return (
    <ul className="help-list">
      {helpTopics.map((topic) => (
        <li key={topic}>
          <Link to={helpPath(topic)} className="help-list__item press">
            <span className="help-list__icon">
              <Icon name={helpIcons[topic]} />
            </span>
            <span>{title(topic)}</span>
            <Icon name="chevron-right" size={20} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

// The help: a list of questions, and one short page for each. An unknown address shows the list.
function Help({ rest }: PageProps): ReactNode {
  const t = useT(messages);
  const title = useT(helpTitles);
  const topic = helpTopics.find((each) => rest === `/${each}`);
  if (topic === undefined)
    return (
      <section className="page help-page">
        <HomeLink />
        <h1 className="page__title">{t("title")}</h1>
        <p>{t("intro")}</p>
        <Topics />
      </section>
    );
  return (
    <section className="page help-page">
      <Link to="/help" className="page__back">
        <Icon name="chevron-left" size={18} />
        {t("all")}
      </Link>
      <h1 className="page__title">{title(topic)}</h1>
      <HelpPage topic={topic} />
    </section>
  );
}

export const feature: WebFeature = {
  id: "help",
  path: "/help",
  Page: Help,
  nav: { label: text(messages, "nav"), icon: "help", place: "left" },
};
