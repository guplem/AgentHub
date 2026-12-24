import type { ReactNode } from "react";
import { FileListing } from "../../../../shared/agent-files.ts";
import type { Agent, AgentLayout } from "../../../../shared/agents.ts";
import { useApi } from "../../../app/api.ts";
import type { AgentViewProps } from "../../../app/feature.ts";
import { HelpLink } from "../../../app/help.tsx";
import { useT } from "../../../app/i18n/index.ts";
import { Link, useRouter } from "../../../app/router.tsx";
import { Button, Icon, Loading } from "../../../app/ui/index.ts";
import { skillLabel } from "../../../app/names.ts";
import { agentPath } from "../paths.ts";
import { ChangeButton, NewSkill } from "./change.tsx";
import { FileView } from "./FileView.tsx";
import {
  areaIcons,
  areasOf,
  crumbsOf,
  filesPath,
  folderName,
  readFilesRoute,
  shownInArea,
  type Shown,
} from "./logic.ts";
import "./files.css";
import { messages } from "./messages.ts";
import { EntryRow, Row } from "./Rows.tsx";

const listingUrl = (agent: Agent, path: string): string =>
  `/api/agents/${encodeURIComponent(agent.id)}/files?${new URLSearchParams({ path }).toString()}`;

function Listing({
  heading,
  agent,
  layout,
  path,
  hide,
}: {
  readonly agent: Agent;
  readonly layout: AgentLayout;
  readonly path: string;
  readonly hide?: (name: string) => boolean;
  // A heading shown above the list, only when the list has something.
  readonly heading?: string;
}): ReactNode {
  const t = useT(messages);
  const { data, error, reload } = useApi(listingUrl(agent, path), FileListing);
  if (data === undefined && error !== null) {
    return (
      <div className="agent-files__problem">
        <p>{t("loadError")}</p>
        <Button variant="secondary" onClick={reload}>
          {t("tryAgain")}
        </Button>
      </div>
    );
  }
  if (data === undefined) return <Loading what="files" />;
  const entries = data.entries.filter((entry) => hide?.(entry.name) !== true);
  if (entries.length === 0) return heading !== undefined ? null : <p className="page__note">{t("empty")}</p>;
  return (
    <section className="agent-files__section">
      {heading !== undefined && <h3 className="agent-files__heading">{heading}</h3>}
      <ul className="agent-files__list">
        {entries.map((entry) => (
          <EntryRow
            key={entry.path}
            entry={entry}
            layout={layout}
            to={filesPath(agent, { kind: entry.kind === "folder" ? "folder" : "file", path: entry.path })}
          />
        ))}
      </ul>
    </section>
  );
}

function Overview({ agent, layout }: { readonly agent: Agent; readonly layout: AgentLayout }): ReactNode {
  const t = useT(messages);
  return (
    <div className="agent-files">
      <ul className="agent-files__list">
        {areasOf(layout).map((item) => (
          <Row
            key={item.area}
            // The panel opens as the panel, not as the code of its page.
            to={
              item.area === "panel"
                ? agentPath(agent.id, "panel")
                : filesPath(agent, { kind: item.kind, path: item.path })
            }
            icon={areaIcons[item.area]}
            title={t(item.area)}
            line={t(`${item.area}Text`)}
            {...(item.area === "exports"
              ? {}
              : {
                  action: <ChangeButton agent={agent} layout={layout} path={item.path} name={t(item.area)} />,
                })}
          />
        ))}
      </ul>
      <section className="agent-files__section">
        <h3 className="agent-files__heading">{t("skills")}</h3>
        <p className="page__note">{t("skillsNote")}</p>
        {layout.skills.length > 0 && (
          <ul className="agent-files__list">
            {layout.skills.map((skill) => (
              <Row
                key={skill.path}
                to={filesPath(agent, { kind: "file", path: skill.path })}
                icon={areaIcons.skills}
                title={skillLabel(skill.name)}
                line={skill.description}
                action={
                  <ChangeButton
                    agent={agent}
                    layout={layout}
                    path={skill.path}
                    name={skillLabel(skill.name)}
                  />
                }
              />
            ))}
          </ul>
        )}
        <NewSkill agent={agent} />
      </section>
      <Listing
        agent={agent}
        layout={layout}
        path=""
        heading={t("other")}
        hide={(name) => shownInArea(name, layout)}
      />
      <HelpLink topic="folder" />
    </div>
  );
}

// The way from the top of the files to the place shown: "Files / Made for you / 2026". A file has its
// own title below, so only a folder names itself here.
function Crumbs({
  agent,
  layout,
  route,
}: {
  readonly agent: Agent;
  readonly layout: AgentLayout | null;
  readonly route: { readonly kind: "folder" | "file"; readonly path: string };
}): ReactNode {
  const t = useT(messages);
  const say = (shown: Shown): string => ("t" in shown ? t(shown.t) : shown.name);
  return (
    <nav className="agent-files__crumbs" aria-label={t("path")}>
      <Link to={filesPath(agent, { kind: "overview" })}>{t("top")}</Link>
      {crumbsOf(route.path, layout).map((crumb, index) => (
        <span key={index} className="agent-files__crumb">
          <span aria-hidden="true">/</span>
          {crumb.path === null ? (
            <span>{say(crumb.shown)}</span>
          ) : (
            <Link to={filesPath(agent, { kind: "folder", path: crumb.path })}>{say(crumb.shown)}</Link>
          )}
        </span>
      ))}
      {route.kind === "folder" && (
        <span className="agent-files__crumb">
          <span aria-hidden="true">/</span>
          <span aria-current="page">{say(folderName(route.path, layout))}</span>
        </span>
      )}
    </nav>
  );
}

// The files tab: the parts of the agent in plain words, then any folder or file inside.
export function FilesTab({ agent, layout, rest }: AgentViewProps): ReactNode {
  const t = useT(messages);
  const { from } = useRouter();
  const route = readFilesRoute(rest);
  if (layout === null) return <Loading what="files" />;
  if (route.kind === "overview") return <Overview agent={agent} layout={layout} />;
  return (
    <div className="agent-files">
      {from !== null && (
        <Link to={from} className="agent-page__back">
          <Icon name="chevron-left" size={18} />
          {t("backToChat")}
        </Link>
      )}
      <Crumbs agent={agent} layout={layout} route={route} />
      {route.kind === "folder" ? (
        <Listing key={route.path} agent={agent} layout={layout} path={route.path} />
      ) : (
        <FileView key={route.path} agent={agent} layout={layout} path={route.path} />
      )}
    </div>
  );
}
