import type { ReactNode } from "react";
import type { BackupPlace, BackupsView } from "../../../shared/backups.ts";
import { FolderWay } from "../../app/folders/FolderWay.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Button, Icon } from "../../app/ui/index.ts";
import { GitHubOffer } from "./GitHub.tsx";
import { githubMessages } from "./github-messages.ts";
import { messages } from "./messages.ts";
import { needsSignIn, PlaceFix, usePlaceTasks, usePlaceWords } from "./PlaceTasks.tsx";
import { useGitHub, type GitHubLogin } from "./use-github.ts";
import { hasPicked } from "./words.ts";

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
  const { name, text } = usePlaceWords()(place);
  const online = place.kind === "github";
  const here = place.kind === "computer";
  const calm = place.problem === null || place.problem === "offline" || place.problem === "slow";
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
        <p className={calm ? "page__note" : "backups-place__bad"}>{text}</p>
        {place.link !== null && !needsSignIn(place) && (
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
        {place.problem !== null && (
          <div>
            <PlaceFix place={place} onChange={onChange} onSignIn={onSignIn} />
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
  const own = useGitHub();
  const github = login ?? own;
  const tasks = usePlaceTasks(onChange);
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
                tasks.remove(place);
              }}
            />
          ))}
        </ul>
      )}
      {tasks.error}
      {more && (
        <>
          <div className="actions">
            <Button
              variant={first ? "primary" : "secondary"}
              icon="folder-plus"
              busy={tasks.adding}
              onClick={tasks.pick}
            >
              {first ? t("addFirst") : t("addPlace")}
            </Button>
          </div>
          <p className="page__note">{t("placesHint")}</p>
          <GitHubOffer view={view} login={github} />
        </>
      )}
      {tasks.dialogs}
    </div>
  );
}
