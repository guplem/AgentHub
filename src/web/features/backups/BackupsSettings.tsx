import type { ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Button, Card, EmptyState, Icon, Spinner } from "../../app/ui/index.ts";
import { BackupChoices } from "./Agents.tsx";
import { useBackups, type Backups } from "./data.ts";
import { messages } from "./messages.ts";
import { BackupPlaces } from "./Places.tsx";
import { hasPicked } from "./words.ts";
import { StateCard, StateLine } from "./StateCard.tsx";

function Loading({ backups }: { readonly backups: Backups }): ReactNode {
  const t = useT(messages);
  if (!backups.failed) return <Spinner />;
  return (
    <EmptyState
      icon="warning"
      title={t("loadFailed")}
      actions={
        <Button variant="primary" onClick={backups.reload}>
          {t("retry")}
        </Button>
      }
    />
  );
}

// Everything about the backups: the state, the places, what is copied, and restore.
export function BackupsSettings(): ReactNode {
  const t = useT(messages);
  const backups = useBackups();
  const { view } = backups;
  if (view === undefined) return <Loading backups={backups} />;
  return (
    <>
      <StateCard view={view} />
      <Card>
        <div className="stack">
          <h2 className="page__heading">{t("places")}</h2>
          {!hasPicked(view) && <p>{t("explain")}</p>}
          <BackupPlaces view={view} onChange={backups.set} />
        </div>
      </Card>
      <Card>
        <div className="stack">
          <h2 className="page__heading">{t("agents")}</h2>
          <BackupChoices view={view} onChange={backups.set} />
        </div>
      </Card>
      <Card>
        <div className="stack">
          <h2 className="page__heading">{t("restoreTitle")}</h2>
          <p className="page__note">{t("restoreText")}</p>
          <Link to="/settings/backups/restore" className="ui-button ui-button--secondary ui-button--md">
            <Icon name="history" size={20} />
            <span className="ui-button__text">{t("restoreButton")}</span>
          </Link>
        </div>
      </Card>
    </>
  );
}

// The backups part of the setup: what a backup is while there is none, and the places.
export function BackupsSetup(): ReactNode {
  const t = useT(messages);
  const backups = useBackups();
  const { view } = backups;
  if (view === undefined) return <Loading backups={backups} />;
  return (
    <div className="stack">
      {!hasPicked(view) && <p>{t("explain")}</p>}
      <BackupPlaces view={view} onChange={backups.set} />
    </div>
  );
}

// One card for the settings page: how the backups are, and the way to them.
export function BackupsSummary(): ReactNode {
  const t = useT(messages);
  const { view, failed } = useBackups();
  return (
    <Card>
      <div className="stack">
        <h2 className="page__heading">{t("title")}</h2>
        {/* Settings tells a problem at the top of the page, with the way to its fix. */}
        {view !== undefined && view.state !== "problem" && <StateLine view={view} />}
        {view === undefined && failed && <p className="page__note">{t("loadFailed")}</p>}
        <Link to="/settings/backups" className="ui-button ui-button--secondary ui-button--md">
          <Icon name="shield" size={20} />
          <span className="ui-button__text">{t("seeBackups")}</span>
        </Link>
      </div>
    </Card>
  );
}
