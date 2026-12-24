import type { ReactNode } from "react";
import type { PageProps, WebFeature } from "../../app/feature.ts";
import { HelpLink } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Link, useRouter } from "../../app/router.tsx";
import { Icon } from "../../app/ui/index.ts";
import "./backups.css";
import { BackupsSettings, HomeNow } from "./BackupsSettings.tsx";
import { useBackupHealth, useBackups } from "./data.ts";
import { messages } from "./messages.ts";
import { BackupNote, FolderNote } from "./Notes.tsx";
import { RestoreAgent } from "./RestoreAgent.tsx";
import { SafePlace } from "./SafePlace.tsx";
import { safeMessages } from "./safe-messages.ts";
import { restoreMessages } from "./restore-messages.ts";

// Pieces that settings and the first-run setup embed.
export { BackupsPlaces, BackupsRow } from "./BackupsSettings.tsx";
export { useGitHubSetup } from "./GitHub.tsx";
export { SafePlace } from "./SafePlace.tsx";
export { useBackups } from "./data.ts";
export { hasPicked } from "./words.ts";
export { RestoreAgent } from "./RestoreAgent.tsx";

function BackupsPage({ rest }: PageProps): ReactNode {
  const t = useT(messages);
  const tRestore = useT(restoreMessages);
  const tSafe = useT(safeMessages);
  const { navigate } = useRouter();
  const { view } = useBackups();
  const restoring = rest === "/restore";
  if (rest === "/home")
    return (
      <section className="page">
        <Link to="/settings/backups" className="page__back">
          <Icon name="chevron-left" size={18} />
          {t("title")}
        </Link>
        <h1 className="page__title">{tSafe("homeTitle")}</h1>
        {view !== undefined && <HomeNow view={view} />}
        <SafePlace
          about="home"
          hasAgents={(view?.agents.length ?? 0) > 0}
          onDone={() => {
            navigate("/settings/backups");
          }}
        />
      </section>
    );
  return (
    <section className="page">
      <Link to={restoring ? "/settings/backups" : "/settings"} className="page__back">
        <Icon name="chevron-left" size={18} />
        {restoring ? tRestore("back") : t("back")}
      </Link>
      <h1 className="page__title">{restoring ? tRestore("title") : t("title")}</h1>
      {restoring ? <RestoreAgent /> : <BackupsSettings />}
      <HelpLink topic="backups" />
    </section>
  );
}

// Backups: the state at a glance, the places, what is copied, and restore.
export const feature: WebFeature = {
  id: "backups",
  path: "/settings/backups",
  Page: BackupsPage,
  useHealth: useBackupHealth,
  agent: { FolderNote, BackupNote },
};
