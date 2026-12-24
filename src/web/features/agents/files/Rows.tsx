import type { ReactNode } from "react";
import type { FileEntry } from "../../../../shared/agent-files.ts";
import type { AgentLayout } from "../../../../shared/agents.ts";
import { useT } from "../../../app/i18n/index.ts";
import { usePreferences } from "../../../app/preferences.tsx";
import { Link } from "../../../app/router.tsx";
import { Icon, type IconName } from "../../../app/ui/index.ts";
import { activityText } from "../format.ts";
import { fileKind, folderName, kindIcons, shownName, type FileKind } from "./logic.ts";
import { messages } from "./messages.ts";

const kindKeys = {
  folder: "kindFolder",
  document: "kindDocument",
  text: "kindText",
  picture: "kindPicture",
  pdf: "kindPdf",
  page: "kindPage",
  sheet: "kindSheet",
  other: "kindOther",
} as const satisfies Record<FileKind, string>;

// One row of the files tab: an icon in a soft circle, a name, and a short line below.
export function Row({
  to,
  icon,
  title,
  line,
  action,
}: {
  readonly to: string;
  readonly icon: IconName;
  readonly title: string;
  readonly line: string;
  // A button beside the arrow, which does not open the row.
  readonly action?: ReactNode;
}): ReactNode {
  return (
    <li className={action === undefined ? undefined : "agent-files__item"}>
      <Link to={to} className="agent-files__row press">
        <span className="agent-files__icon">
          <Icon name={icon} />
        </span>
        <span className="agent-files__text">
          <span className="agent-files__title">{title}</span>
          {line !== "" && <span className="agent-files__line">{line}</span>}
        </span>
        <Icon name="chevron-right" size={18} className="agent-files__chevron" />
      </Link>
      {action !== undefined && <span className="agent-files__action">{action}</span>}
    </li>
  );
}

// A file or folder of a listing, with its plain name, its kind and the day of its last change.
export function EntryRow({
  entry,
  layout,
  to,
}: {
  readonly entry: FileEntry;
  readonly layout: AgentLayout;
  readonly to: string;
}): ReactNode {
  const t = useT(messages);
  const { language } = usePreferences();
  const kind = fileKind(entry);
  const shown = kind === "folder" ? folderName(entry.path, layout) : shownName(entry.path, layout);
  const day = activityText(entry.modifiedAt, new Date(), language, {
    today: t("today"),
    yesterday: t("yesterday"),
  });
  const line = kind === "folder" ? t("kindFolder") : [t(kindKeys[kind]), day].join(" · ");
  return <Row to={to} icon={kindIcons[kind]} title={"t" in shown ? t(shown.t) : shown.name} line={line} />;
}
