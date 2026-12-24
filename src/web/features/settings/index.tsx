import type { ReactNode } from "react";
import type { PageProps, WebFeature } from "../../app/feature.ts";
import { brokenAreas } from "../../app/health-list.ts";
import { useProblems } from "../../app/health.tsx";
import { HelpLink } from "../../app/help.tsx";
import { HomeLink } from "../../app/HomeLink.tsx";
import { text, useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Card, Icon, Rows } from "../../app/ui/index.ts";
import { BackupsRow } from "../backups/index.tsx";
import { ComputerRow, VersionLine } from "../desktop/index.tsx";
import { EnginesRow } from "../engines/index.tsx";
import { ProfilesRow } from "../profiles/index.tsx";
import { DevicesRow, NotificationsRow, NotificationsSwitch } from "../remote/index.tsx";
import { SetupRow, SetupUnfinished } from "../setup/index.tsx";
import { LookRow, LookSettings } from "./Look.tsx";
import { messages } from "./messages.ts";
import { Problems } from "./Problems.tsx";
import "./settings.css";

const path = "/settings";

// What needs the person first, once. Then one line for each area, with its state: the details are on a
// page each.
function List(): ReactNode {
  const t = useT(messages);
  const problems = useProblems();
  const broken = brokenAreas(problems);
  return (
    <section className="page">
      <HomeLink />
      <h1 className="page__title">{t("title")}</h1>
      <SetupUnfinished />
      <Problems problems={problems} />
      {problems.length > 0 && <HelpLink topic="red" />}
      {/* What a person uses most, and sets up first, comes first. */}
      <Rows>
        <EnginesRow
          alert={broken.has("ai")}
          broken={problems.find(({ area }) => area === "ai")?.engine ?? null}
        />
        <ProfilesRow />
        <DevicesRow alert={broken.has("devices")} />
        <BackupsRow alert={broken.has("backups")} />
        <NotificationsRow to={`${path}/notifications`} />
        <ComputerRow alert={broken.has("computer")} />
        <LookRow to={`${path}/look`} />
        <SetupRow />
      </Rows>
      <VersionLine />
    </section>
  );
}

// A small page of the settings themselves.
function Detail({ title, children }: { readonly title: string; readonly children: ReactNode }): ReactNode {
  const t = useT(messages);
  return (
    <section className="page">
      <Link to={path} className="page__back">
        <Icon name="chevron-left" size={18} />
        {t("back")}
      </Link>
      <h1 className="page__title">{title}</h1>
      {children}
    </section>
  );
}

function SettingsPage({ rest }: PageProps): ReactNode {
  const t = useT(messages);
  if (rest === "/look")
    return (
      <Detail title={t("look")}>
        <LookSettings />
      </Detail>
    );
  if (rest === "/notifications")
    return (
      <Detail title={t("notifications")}>
        <Card>
          <NotificationsSwitch steps="/connect" />
        </Card>
      </Detail>
    );
  return <List />;
}

export const feature: WebFeature = {
  id: "settings",
  path,
  Page: SettingsPage,
  nav: {
    label: text(messages, "nav"),
    icon: "settings",
    place: "right",
    useAlert: () => useProblems().length > 0,
  },
};
