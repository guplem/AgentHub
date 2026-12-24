import type { CSSProperties, ReactNode } from "react";
import type { AgentColor } from "../../../shared/agent-colors.ts";
import type { AgentDetail, AgentLayout } from "../../../shared/agents.ts";
import { useFeatures } from "../../app/agents-context.tsx";
import type { AgentTab } from "../../app/feature.ts";
import { HomeNews, WithHome } from "../../app/HomeLink.tsx";
import { translate } from "../../app/i18n/define.ts";
import { useT } from "../../app/i18n/index.ts";
import { useNoAnswer } from "../../app/no-answer.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { Link, useRouter } from "../../app/router.tsx";
import { AgentAvatar, Button, EmptyState, Icon, Loading, TabPanel, Tabs } from "../../app/ui/index.ts";
import { removingAgents, useAgentDetail } from "./data.ts";
import { filesTab } from "./files/index.ts";
import { messages } from "./messages.ts";
import { agentPath } from "./paths.ts";
import { AgentSettings } from "./Settings.tsx";

// Tab ids that the agent page keeps for itself: "settings" is the address of the settings.
const reservedTabs = new Set(["settings", filesTab.id]);

// The tabs of every feature, with the files tab of this feature, in their order. A tab with a kept
// id, the same id as an earlier one, or nothing to show for this folder is left out.
export function agentTabs(tabs: readonly AgentTab[], layout: AgentLayout): AgentTab[] {
  const seen = new Set<string>();
  const usable = tabs.filter((tab) => {
    if (reservedTabs.has(tab.id) || seen.has(tab.id) || tab.shows?.(layout) === false) return false;
    seen.add(tab.id);
    return true;
  });
  return [...usable, filesTab].sort((a, b) => a.order - b.order);
}

// Inside the page of an agent, its colour takes the place of the colour of the app, so every button,
// link, switch and field there is the agent's.
export function agentAccent(color: AgentColor): CSSProperties {
  const ink = `var(--agent-${color}-ink)`;
  return {
    "--agent-ink": ink,
    "--accent": ink,
    "--accent-ink": "var(--surface)",
    "--accent-soft": `var(--agent-${color}-bg)`,
    "--accent-soft-ink": ink,
    "--focus-ring": `0 0 0 3px color-mix(in srgb, ${ink} 42%, transparent)`,
  } as CSSProperties;
}

function Header({
  detail,
  settings,
}: {
  readonly detail: AgentDetail;
  readonly settings: boolean;
}): ReactNode {
  const t = useT(messages);
  const { from } = useRouter();
  const features = useFeatures();
  const sides = features.flatMap((feature) => feature.agent?.side ?? []).sort((a, b) => a.order - b.order);
  const { agent, layout } = detail;
  return (
    <aside className="agent-page__side">
      <div className="agent-page__who">
        {/* One way back: from the settings to the chat or the agent, and from the agent to the list. A
            phone shows the arrow alone. */}
        <Link to={settings ? (from ?? agentPath(agent.id)) : "/"} className="agent-page__back">
          <Icon name="chevron-left" size={18} />
          <span className="agent-page__back-text">
            {settings ? t(from === null ? "backToAgent" : "backToChat") : t("back")}
          </span>
          {!settings && <HomeNews open={agent.id} />}
        </Link>
        <AgentAvatar color={agent.color} icon={agent.icon} />
        <h1 className="agent-page__name" title={agent.name}>
          {agent.name}
        </h1>
        {!settings && (
          <Link
            to={agentPath(agent.id, "settings")}
            className="agent-page__settings press"
            aria-label={t("settingsLink")}
            title={t("settingsLink")}
          >
            <Icon name="settings" />
          </Link>
        )}
      </div>
      {sides.map((side) => (
        <side.Panel key={side.id} agent={agent} layout={layout} rest="/" />
      ))}
    </aside>
  );
}

function Warnings({ detail }: { readonly detail: AgentDetail }): ReactNode {
  const t = useT(messages);
  const warnings = detail.layout.warnings;
  if (warnings.length === 0) return null;
  return (
    <div className="agent-page__warnings">
      {warnings.map((warning) => (
        <p key={warning} className="agent-page__warning" role="note">
          <Icon name={warning === "missing-folder" ? "warning" : "info"} size={20} />
          <span>{warning === "missing-folder" ? t("warnMissing") : t("warnNoInstructions")}</span>
        </p>
      ))}
    </div>
  );
}

// One agent: its avatar and name, the side lists of other features, and the tabs.
export function AgentPage({
  id,
  tab,
  rest,
  settings,
}: {
  readonly id: string;
  readonly tab: string | null;
  readonly rest: string;
  readonly settings: boolean;
}): ReactNode {
  const t = useT(messages);
  const noAnswer = useNoAnswer();
  const { navigate } = useRouter();
  const features = useFeatures();
  const { detail, error, reload, setAgent } = useAgentDetail(id);
  if (error === "not-found" && removingAgents.has(id))
    return (
      <WithHome>
        <Loading what="removing" />
      </WithHome>
    );
  if (error === "not-found") {
    return (
      <EmptyState
        icon="bot"
        title={t("notFoundTitle")}
        text={t("notFoundText")}
        actions={
          <Link to="/" className="agent-page__back">
            <Icon name="chevron-left" size={18} />
            {t("back")}
          </Link>
        }
      />
    );
  }
  if (detail === undefined && error !== null) {
    return (
      <WithHome>
        <EmptyState
          icon="wifi-off"
          title={t("loadError")}
          text={noAnswer}
          actions={
            <Button variant="secondary" icon="refresh" onClick={reload}>
              {t("tryAgain")}
            </Button>
          }
        />
      </WithHome>
    );
  }
  if (detail === undefined)
    return (
      <WithHome>
        <Loading what="agent" />
      </WithHome>
    );
  const tabs = agentTabs(
    features.flatMap((feature) => feature.agent?.tabs ?? []),
    detail.layout,
  );
  const current = tabs.find((item) => item.id === tab) ?? tabs[0];
  return (
    <div className="agent-page" style={agentAccent(detail.agent.color)}>
      <Header detail={detail} settings={settings} />
      <div className="agent-page__main">
        <Warnings detail={detail} />
        {settings ? (
          <AgentSettings agent={detail.agent} onSaved={setAgent} />
        ) : (
          current !== undefined && (
            <>
              <TabsRow
                tabs={tabs}
                value={current.id}
                color={detail.agent.color}
                label={t("tabs")}
                onChange={(next) => {
                  const resume = tabs.find((item) => item.id === next)?.resume?.(id) ?? "";
                  navigate(agentPath(id, next) + resume);
                }}
              />
              <TabPanel tabs="agent-tabs" item={current.id} className="agent-page__panel">
                <current.Panel
                  agent={detail.agent}
                  layout={detail.layout}
                  rest={current.id === tab ? rest : "/"}
                />
              </TabPanel>
            </>
          )
        )}
      </div>
    </div>
  );
}

function TabsRow({
  tabs,
  value,
  color,
  label,
  onChange,
}: {
  readonly tabs: readonly AgentTab[];
  readonly value: string;
  readonly color: AgentDetail["agent"]["color"];
  readonly label: string;
  readonly onChange: (id: string) => void;
}): ReactNode {
  const { language } = usePreferences();
  const items = tabs.map((tab) => ({
    id: tab.id,
    label: translate(tab.label.catalogue, language, tab.label.key),
    icon: tab.icon,
  }));
  return (
    <Tabs id="agent-tabs" items={items} value={value} onChange={onChange} agentColor={color} label={label} />
  );
}
