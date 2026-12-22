import type { ReactNode } from "react";
import type { PageProps, WebFeature } from "../../app/feature.ts";
import { HelpLink } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Icon } from "../../app/ui/index.ts";
import "./backups.css";
import { BackupsSettings } from "./BackupsSettings.tsx";
import { useBackupHealth } from "./data.ts";
import { messages } from "./messages.ts";
import { RestoreAgent } from "./RestoreAgent.tsx";
import { restoreMessages } from "./restore-messages.ts";

// Pieces that settings and the setup wizard embed. The wizard does not exist yet, so `@public`
// keeps knip from calling them unused.
export { BackupsSummary } from "./BackupsSettings.tsx";
/** @public */
export { BackupsSetup } from "./BackupsSettings.tsx";
/** @public */
export { RestoreAgent } from "./RestoreAgent.tsx";

function BackupsPage({ rest }: PageProps): ReactNode {
  const t = useT(messages);
  const tRestore = useT(restoreMessages);
  const restoring = rest === "/restore";
  return (
    <section className="page">
      <Link to={restoring ? "/settings/backups" : "/settings"} className="agent-page__back">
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
};
