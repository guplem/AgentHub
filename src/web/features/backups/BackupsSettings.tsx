import type { ReactNode } from "react";
import type { BackupsView } from "../../../shared/backups.ts";
import { FolderWay, useFolderWay } from "../../app/folders/FolderWay.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Button, Card, EmptyState, Loading, Row, Rows } from "../../app/ui/index.ts";
import { BackupChoices } from "./Agents.tsx";
import { useBackups, type Backups } from "./data.ts";
import { messages } from "./messages.ts";
import { BackupPlaces } from "./Places.tsx";
import { safeMessages } from "./safe-messages.ts";
import { homeKey, programName } from "./words.ts";
import type { GitHubLogin } from "./use-github.ts";
import { chatsOnlyHere, headline, needsFirstPlace, uncopied, type Headline } from "./state.ts";
import { StateCard } from "./StateCard.tsx";
import { stateMessages } from "./state-messages.ts";

function NoBackups({ backups }: { readonly backups: Backups }): ReactNode {
  const t = useT(messages);
  if (!backups.failed) return <Loading what="backups" />;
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
  const tSafe = useT(safeMessages);
  const way = useFolderWay();
  const backups = useBackups();
  const { view } = backups;
  if (view === undefined) return <NoBackups backups={backups} />;
  return (
    <>
      <StateCard view={view} onChange={backups.set} />
      {/* With no place yet, only the first card matters, and the way to an old backup. */}
      {view.state !== "no-place" && (
        <>
          {(view.places.length > 0 || !needsFirstPlace(view)) && (
            <Card>
              <div className="stack">
                <h2 className="page__heading">{t("places")}</h2>
                <BackupPlaces view={view} onChange={backups.set} />
              </div>
            </Card>
          )}
          <Card>
            <div className="stack">
              <h2 className="page__heading">{t("agents")}</h2>
              <BackupChoices view={view} onChange={backups.set} />
            </div>
          </Card>
        </>
      )}
      <Rows>
        <Row
          to="/settings/backups/restore"
          area="restore"
          icon="history"
          title={t("restoreTitle")}
          note={t("restoreText")}
        />
        <Row
          to="/settings/backups/home"
          area="home"
          icon="folder-open"
          title={tSafe("homeTitle")}
          note={way(view.home.path)}
        />
      </Rows>
    </>
  );
}

// Where new agents go now, and what keeps that folder safe.
export function HomeNow({ view }: { readonly view: BackupsView }): ReactNode {
  const { home } = view;
  const t = useT(safeMessages);
  const tBackups = useT(messages);
  return (
    <div>
      <p>{t(homeKey(home), { program: programName(home.online, tBackups("otherProgram")) })}</p>
      <FolderWay path={home.path} />
      <p className="page__note">{t("changeText")}</p>
    </div>
  );
}

// The places alone, with what each one needs, for a page that adds them in its own way.
export function BackupsPlaces({ login }: { readonly login?: GitHubLogin }): ReactNode {
  const backups = useBackups();
  const { view } = backups;
  if (view === undefined) return <NoBackups backups={backups} />;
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
      about={t("rowAbout")}
      note={note}
      failed={failed}
      alert={alert}
    />
  );
}
type RowState = Headline extends `state-${infer Name}` ? Name : never;
