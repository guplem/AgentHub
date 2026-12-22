import type { ReactNode } from "react";
import type { BackupsView } from "../../../shared/backups.ts";
import { FolderWay } from "../../app/folders/FolderWay.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Button, Card, EmptyState, Icon, Row, Spinner } from "../../app/ui/index.ts";
import { BackupChoices } from "./Agents.tsx";
import { useBackups, type Backups } from "./data.ts";
import { messages } from "./messages.ts";
import { BackupPlaces } from "./Places.tsx";
import { safeMessages } from "./safe-messages.ts";
import { hasPicked, homeKey, programName } from "./words.ts";
import type { GitHubLogin } from "./use-github.ts";
import { chatsOnlyHere, headline, uncopied, type Headline } from "./state.ts";
import { StateCard } from "./StateCard.tsx";
import { stateMessages } from "./state-messages.ts";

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
      <StateCard view={view} onChange={backups.set} />
      <HomeCard view={view} />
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

// Where new agents go, and what keeps that folder safe.
function HomeCard({ view }: { readonly view: BackupsView }): ReactNode {
  const { home } = view;
  const t = useT(safeMessages);
  const tBackups = useT(messages);
  const key = homeKey(home);
  return (
    <Card>
      <div className="stack">
        <h2 className="page__heading">{t("homeTitle")}</h2>
        <FolderWay path={home.path} />
        <p>{t(key, { program: programName(home.online, tBackups("otherProgram")) })}</p>
        <p className="page__note">{t("changeText")}</p>
        <Link to="/settings/backups/home" className="ui-button ui-button--secondary ui-button--md">
          <Icon name="folder-open" size={20} />
          <span className="ui-button__text">{t("change")}</span>
        </Link>
      </div>
    </Card>
  );
}

// The places alone, with what each one needs, for a page that adds them in its own way.
export function BackupsPlaces({ login }: { readonly login?: GitHubLogin }): ReactNode {
  const backups = useBackups();
  const { view } = backups;
  if (view === undefined) return <Loading backups={backups} />;
  return <BackupPlaces view={view} onChange={backups.set} more={false} login={login} />;
}

// The line of the settings: how the backups are, in a few words.
export function BackupsRow({ alert }: { readonly alert: boolean }): ReactNode {
  const t = useT(messages);
  const tState = useT(stateMessages);
  const { view, failed } = useBackups();
  const left = view === undefined ? [] : uncopied(view);
  const key = view === undefined ? null : headline(view);
  // One name fits in the line. More do not.
  const note =
    key === null
      ? null
      : key === "state-safe" && view !== undefined && chatsOnlyHere(view)
        ? tState("row-chats-here")
        : key === "state-all-but" && left.length > 1
          ? tState("row-all-but-many", { count: left.length })
          : tState(`row-${key.slice("state-".length) as RowState}`, {
              name: left[0]?.name ?? "",
              count: left.length,
            });
  return (
    <Row
      area="backups"
      to="/settings/backups"
      icon="shield"
      title={t("title")}
      note={note}
      failed={failed}
      alert={alert}
    />
  );
}
type RowState = Headline extends `state-${infer Name}` ? Name : never;
