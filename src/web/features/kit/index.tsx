import { useState, type ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import type { WebFeature } from "../../app/feature.ts";
import {
  Button,
  Card,
  Disclosure,
  EmptyState,
  Loading,
  Markdown,
  Progress,
  Row,
  Rows,
  Steps,
  TabPanel,
  Tabs,
  ToastProvider,
  type TabItem,
} from "../../app/ui/index.ts";
import { Agents } from "./Agents.tsx";
import { Buttons, Fields, FolderPicking, Overlays } from "./Controls.tsx";
import { messages } from "./messages.ts";
import { Section, columnStyle, rowStyle } from "./Section.tsx";

function Page(): ReactNode {
  const t = useT(messages);
  const [tab, setTab] = useState("chat");
  const [colorTab, setColorTab] = useState("panel");
  const items: readonly TabItem[] = [
    { id: "panel", label: t("tabPanel"), icon: "grid" },
    { id: "chat", label: t("tabChat"), icon: "message" },
    { id: "files", label: t("tabFiles"), icon: "folder" },
  ];
  return (
    <ToastProvider>
      <main
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 40,
          maxWidth: 960,
          margin: "0 auto",
          padding: "32px 16px 96px",
        }}
      >
        <header>
          <h1 style={{ margin: 0, fontSize: "var(--text-title)", fontWeight: 800 }}>{t("title")}</h1>
          <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>{t("intro")}</p>
        </header>
        <Buttons />
        <Section title={t("cards")}>
          <div style={columnStyle}>
            <Card>{t("cardText")}</Card>
            <Card as="button">{t("cardButton")}</Card>
          </div>
        </Section>
        <Section title={t("rows")}>
          <div style={columnStyle}>
            <Rows>
              <Row to="/kit" icon="shield" title={t("rowTitle")} note={t("rowNote")} />
              <Row to="/kit" icon="laptop" title={t("rowTitle")} note={t("rowNote")} alert />
            </Rows>
          </div>
        </Section>
        <Section title={t("tabs")}>
          <Tabs id="kit-tabs" items={items} value={tab} onChange={setTab} label={t("tabs")} />
          <TabPanel tabs="kit-tabs" item={tab} />
          <Tabs
            id="kit-tabs-orange"
            items={items}
            value={colorTab}
            onChange={setColorTab}
            agentColor="orange"
            label={t("tabs")}
          />
          <TabPanel tabs="kit-tabs-orange" item={colorTab} />
        </Section>
        <Fields />
        <Overlays />
        <FolderPicking />
        <Section title={t("progress")}>
          <div style={columnStyle}>
            <Progress value={0.6} label={t("progressName")} />
            <Progress label={t("progressNameLoading")} />
            <Steps current={2} total={5} title={t("stepTitle")} />
            <div style={rowStyle}>
              <Loading what="agents" />
              <Button variant="ghost" busy>
                {t("busy")}
              </Button>
            </div>
          </div>
        </Section>
        <Section title={t("more")}>
          <Disclosure label={t("moreLabel")}>
            <p>{t("moreText")}</p>
          </Disclosure>
        </Section>
        <Section title={t("empty")}>
          <Card>
            <EmptyState
              icon="bot"
              title={t("emptyTitle")}
              text={t("emptyText")}
              actions={
                <Button variant="primary" icon="plus">
                  {t("emptyAction")}
                </Button>
              }
            />
          </Card>
        </Section>
        <Section title={t("markdown")}>
          <Card>
            <Markdown text={t("markdownSample")} />
          </Card>
        </Section>
        <Agents />
      </main>
    </ToastProvider>
  );
}

export const feature: WebFeature = { id: "kit", path: "/kit", Page };
