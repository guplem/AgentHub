import { useState, type ReactNode } from "react";
import { BackupsView, type BackupPlace } from "../../../shared/backups.ts";
import { api } from "../../app/api.ts";
import { FolderPickerDialog } from "../../app/folders/FolderPickerDialog.tsx";
import { FolderWay } from "../../app/folders/FolderWay.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Button, Dialog, Icon, useToast } from "../../app/ui/index.ts";
import { useAgo } from "./data.ts";
import { messages } from "./messages.ts";
import { githubMessages } from "./github-messages.ts";
import { GitHubOffer } from "./GitHub.tsx";
import { useGitHub, type GitHubLogin } from "./use-github.ts";
import { errorKey, folderName, githubKey, hasPicked, lastAt, placeKey, programName } from "./words.ts";

interface PartProps {
  readonly view: BackupsView;
  readonly onChange: (view: BackupsView) => void;
}

function PlaceRow({
  place,
  onChange,
  onRemove,
  onSignIn,
}: {
  readonly place: BackupPlace;
  readonly onChange: (view: BackupsView) => void;
  readonly onRemove: () => void;
  readonly onSignIn: () => void;
}): ReactNode {
  const t = useT(messages);
  const tGitHub = useT(githubMessages);
  const toast = useToast();
  const ago = useAgo();
  const [busy, setBusy] = useState(false);
  const send = (path: string): void => {
    setBusy(true);
    api.post(path, {}, BackupsView).then(
      (view) => {
        setBusy(false);
        onChange(view);
      },
      () => {
        setBusy(false);
        toast.show("error", t("failed"));
      },
    );
  };
  const online = place.kind === "github";
  const here = place.kind === "computer";
  const name = online ? tGitHub("name") : here ? t("thisComputer") : folderName(place.path);
  const calm = place.problem === null || place.problem === "offline" || place.problem === "slow";
  const when = {
    when: ago(lastAt(place) ?? new Date().toISOString()),
    program: programName(place.online, t("otherProgram")),
  };
  const words = githubKey(place);
  const signIn = online && (place.problem === "signed-out" || place.problem === "changed");
  const startAgain = !online && place.problem === "changed";
  return (
    <li className="backups-place" data-problem={place.problem ?? "none"}>
      <span className={`backups-place__icon${calm ? "" : " backups-place__icon--bad"}`}>
        <Icon
          name={calm ? (online || place.online !== null ? "cloud" : here ? "laptop" : "drive") : "warning"}
          size={22}
        />
      </span>
      <div className="backups-place__text">
        <p className="backups-place__name">{name}</p>
        {online && <p className="page__note">{place.path}</p>}
        {!online && !here && <FolderWay path={place.path} />}
        <p className={calm ? "page__note" : "backups-place__bad"}>
          {words === null ? t(placeKey(place), when) : tGitHub(words, when)}
        </p>
        {place.link !== null && !signIn && (
          <a
            href={place.problem === "public" ? `${place.link}/settings` : place.link}
            target="_blank"
            rel="noreferrer"
            className="backups-place__link"
          >
            {tGitHub(place.problem === "public" ? "openSettings" : "open")}
            <Icon name="external-link" size={16} />
          </a>
        )}
        {signIn && (
          <div>
            <Button size="sm" variant="primary" onClick={onSignIn}>
              {tGitHub("signIn")}
            </Button>
          </div>
        )}
        {place.problem !== null && !signIn && (
          <div>
            <Button
              size="sm"
              icon="refresh"
              busy={busy}
              onClick={() => {
                send(startAgain ? `/api/backups/places/${place.id}/again` : "/api/backups/now");
              }}
            >
              {startAgain ? t("startAgain") : t("retry")}
            </Button>
          </div>
        )}
      </div>
      {!here && (
        <Button
          iconOnly
          size="sm"
          variant="ghost"
          icon="trash"
          label={t("remove", { name })}
          onClick={onRemove}
        />
      )}
    </li>
  );
}

// The places that hold the copies: add one, remove one, and what each one needs.
export function BackupPlaces({
  view,
  onChange,
  more = true,
  login,
}: PartProps & {
  // False shows only the places that are there.
  readonly more?: boolean;
  // The sign-in to GitHub of the page around it, which shows its steps.
  readonly login?: GitHubLogin | undefined;
}): ReactNode {
  const t = useT(messages);
  const tGitHub = useT(githubMessages);
  const toast = useToast();
  const own = useGitHub();
  const github = login ?? own;
  const nameOf = (place: BackupPlace): string =>
    place.kind === "github" ? tGitHub("name") : folderName(place.path);
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<BackupPlace | null>(null);
  const add = async (path: string): Promise<void> => {
    setPicking(false);
    setAdding(true);
    setError(null);
    try {
      onChange(await api.post("/api/backups/places", { path }, BackupsView));
      toast.show("success", t("added", { name: folderName(path) }));
    } catch (failure) {
      setError(t(errorKey(failure)));
    }
    setAdding(false);
  };
  const remove = async (place: BackupPlace): Promise<void> => {
    setRemoving(null);
    try {
      onChange(await api.delete(`/api/backups/places/${place.id}`, BackupsView));
      toast.show("success", t("removed", { name: nameOf(place) }));
    } catch {
      toast.show("error", t("failed"));
    }
  };
  const first = !hasPicked(view);
  return (
    <div className="stack">
      {view.places.length > 0 && (
        <ul className="backups-places">
          {view.places.map((place) => (
            <PlaceRow
              key={place.id}
              place={place}
              onChange={onChange}
              onSignIn={github.connect}
              onRemove={() => {
                setRemoving(place);
              }}
            />
          ))}
        </ul>
      )}
      {error !== null && (
        <p className="backups-place__bad" role="alert">
          {error}
        </p>
      )}
      {more && (
        <>
          <div>
            <Button
              variant={first ? "primary" : "secondary"}
              icon="folder-plus"
              busy={adding}
              onClick={() => {
                setPicking(true);
              }}
            >
              {first ? t("addFirst") : t("addPlace")}
            </Button>
          </div>
          <p className="page__note">{t("placesHint")}</p>
          <GitHubOffer view={view} login={github} />
        </>
      )}
      <FolderPickerDialog
        open={picking}
        start={null}
        title={t("pickTitle")}
        onClose={() => {
          setPicking(false);
        }}
        onPick={(path) => void add(path)}
      />
      <Dialog
        open={removing !== null}
        title={t("removeTitle")}
        onClose={() => {
          setRemoving(null);
        }}
        actions={
          <>
            <Button
              onClick={() => {
                setRemoving(null);
              }}
            >
              {t("cancel")}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (removing !== null) void remove(removing);
              }}
            >
              {t("removeYes")}
            </Button>
          </>
        }
      >
        {removing !== null && (
          <p>
            {removing.kind === "github" ? tGitHub("removeText") : t("removeText", { name: nameOf(removing) })}
          </p>
        )}
      </Dialog>
    </div>
  );
}
