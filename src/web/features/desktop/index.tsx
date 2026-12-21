import type { ReactNode } from "react";
import type { WebFeature } from "../../app/feature.ts";
import { useT } from "../../app/i18n/index.ts";
import { ComputerSettings } from "./ComputerSettings.tsx";
import { messages } from "./messages.ts";

// The settings of Agent Hub as a program on this computer. Settings embeds them; the page is a
// direct address for them.
export { ComputerSettings } from "./ComputerSettings.tsx";

function ComputerPage(): ReactNode {
  const t = useT(messages);
  return (
    <section className="page">
      <h1 className="page__title">{t("title")}</h1>
      <ComputerSettings heading={false} />
    </section>
  );
}

export const feature: WebFeature = {
  id: "desktop",
  path: "/settings/computer",
  Page: ComputerPage,
};
