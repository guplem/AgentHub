import type { ReactNode } from "react";
import type { WebFeature } from "../../app/feature.ts";
import { useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Icon } from "../../app/ui/index.ts";
import { SharedNote } from "../profiles/index.tsx";
import { ComputerSettings } from "./ComputerSettings.tsx";
import { useComputerHealth } from "./health.ts";
import { messages } from "./messages.ts";

// The settings of Agent Hub as a program on this computer. Settings embeds them; the page is a
// direct address for them.
export { ComputerRow } from "./ComputerRow.tsx";
export { VersionLine } from "./VersionLine.tsx";
export { ComputerSettings } from "./ComputerSettings.tsx";

function ComputerPage(): ReactNode {
  const t = useT(messages);
  return (
    <section className="page">
      <Link to="/settings" className="page__back">
        <Icon name="chevron-left" size={18} />
        {t("back")}
      </Link>
      <h1 className="page__title">{t("title")}</h1>
      <SharedNote />
      <ComputerSettings />
    </section>
  );
}

export const feature: WebFeature = {
  id: "desktop",
  path: "/settings/computer",
  Page: ComputerPage,
  useHealth: useComputerHealth,
};
