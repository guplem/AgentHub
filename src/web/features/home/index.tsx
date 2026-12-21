import type { ReactNode } from "react";
import type { WebFeature } from "../../app/feature.ts";
import { text, useT } from "../../app/i18n/index.ts";
import { EmptyState } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";

function HomePage(): ReactNode {
  const t = useT(messages);
  return (
    <section className="page">
      <h1 className="page__title">{t("title")}</h1>
      <EmptyState icon="bot" title={t("emptyTitle")} text={t("emptyText")} />
    </section>
  );
}

// The start page. The agents feature will fill it with the grid of agents.
export const feature: WebFeature = {
  id: "home",
  path: "/",
  Page: HomePage,
  nav: { label: text(messages, "nav"), icon: "grid", order: 0 },
};
