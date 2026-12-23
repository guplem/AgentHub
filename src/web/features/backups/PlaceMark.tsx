import type { ReactNode } from "react";
import type { SyncProgram } from "../../../shared/protection.ts";
import { Icon, type IconName } from "../../app/ui/index.ts";
import { programName } from "./words.ts";
import dropbox from "./logos/dropbox.svg";
import github from "./logos/github.svg";
import drive from "./logos/google-drive.png";

// The vendors' own files, unchanged (`logos/README.md`). OneDrive keeps our cloud: Microsoft allows no
// use of its icon. iCloud Drive keeps it too: Apple gives no licence for its icon.
const logos: Readonly<Partial<Record<SyncProgram | "github", string>>> = {
  "google-drive": drive,
  dropbox,
  github,
};

// The mark of a place: the logo of its service, or an icon of the app. Where the text
// beside it does not name the service, the picture does.
export function PlaceMark({
  service,
  icon,
  beside = "",
  bad = false,
}: {
  readonly service: SyncProgram | "github" | null;
  // For a place with no logo.
  readonly icon: IconName;
  // The name or the path beside it.
  readonly beside?: string;
  // The place needs the person, which counts more than its logo.
  readonly bad?: boolean;
}): ReactNode {
  const name = service === "github" ? "GitHub" : programName(service, "");
  const logo = service === null ? undefined : logos[service];
  if (bad)
    return (
      <span className="backups-place__icon backups-place__icon--bad">
        <Icon name="warning" size={22} />
      </span>
    );
  if (logo === undefined)
    return (
      <span className="backups-place__icon">
        <Icon name={icon} size={22} />
      </span>
    );
  return (
    <span className="backups-place__icon backups-place__icon--logo">
      <img src={logo} alt={beside.includes(name) ? "" : name} width={26} height={26} />
    </span>
  );
}
