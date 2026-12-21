import type { ReactNode } from "react";
import type { FileEntry } from "../../../../shared/agent-files.ts";
import { useT } from "../../../app/i18n/index.ts";
import { usePreferences } from "../../../app/preferences.tsx";
import { Link } from "../../../app/router.tsx";
import { Icon, type IconName } from "../../../app/ui/index.ts";
import { sizeText } from "../format.ts";
import { fileKind, kindIcons, type FileKind } from "./logic.ts";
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
}: {
  readonly to: string;
  readonly icon: IconName;
  readonly title: string;
  readonly line: string;
}): ReactNode {
  return (
    <li>
      <Link to={to} className="agent-files__row">
        <span className="agent-files__icon">
          <Icon name={icon} />
        </span>
        <span className="agent-files__text">
          <span className="agent-files__title">{title}</span>
          {line !== "" && <span className="agent-files__line">{line}</span>}
        </span>
        <Icon name="chevron-right" size={18} className="agent-files__chevron" />
      </Link>
    </li>
  );
}

// A file or folder of a listing, with the plain name of its kind and its size.
export function EntryRow({ entry, to }: { readonly entry: FileEntry; readonly to: string }): ReactNode {
  const t = useT(messages);
  const { language } = usePreferences();
  const kind = fileKind(entry);
  const line =
    kind === "folder" ? t(kindKeys.folder) : `${t(kindKeys[kind])} · ${sizeText(entry.size, language)}`;
  return <Row to={to} icon={kindIcons[kind]} title={entry.name} line={line} />;
}
