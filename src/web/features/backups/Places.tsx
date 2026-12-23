import { useEffect, useRef, type ReactNode } from "react";
import type { BackupPlace, BackupsView } from "../../../shared/backups.ts";
import { FolderWay } from "../../app/folders/FolderWay.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Button, Icon, type Press } from "../../app/ui/index.ts";
import { useAgo } from "./data.ts";
import { GitHubOffer } from "./GitHub.tsx";
import { githubMessages } from "./github-messages.ts";
import { messages } from "./messages.ts";
import { PlaceMark } from "./PlaceMark.tsx";
import { needsSignIn, PlaceFix, usePlaceTasks, usePlaceWords } from "./PlaceTasks.tsx";
import { lastShown, needsFirstPlace, troubleOf } from "./state.ts";
import { useGitHub, type GitHubLogin } from "./use-github.ts";

interface PartProps {
  readonly view: BackupsView;
  readonly onChange: (view: BackupsView) => void;
}

function PlaceRow({
  place,
  onChange,
  leaving,
  onRemove,
  fixedAbove,
  onSignIn,
  shown,
}: {
  // The time of the last copy that the page shows already.
  readonly shown: string | null;
  readonly place: BackupPlace;
  readonly onChange: (view: BackupsView) => void;
  // The top card has the button for this place already.
  readonly fixedAbove: boolean;
  readonly leaving: boolean;
  readonly onRemove: () => void;
  readonly onSignIn: Press;
}): ReactNode {
  const t = useT(messages);
  const tGitHub = useT(githubMessages);
  const { name, text } = usePlaceWords(shown)(place);
  const online = place.kind === "github";
  const here = place.kind === "computer";
  const calm = place.problem === null || place.problem === "offline" || place.problem === "slow";
  return (
    <li className="backups-place" data-problem={place.problem ?? "none"}>
      <PlaceMark
        service={online ? "github" : place.online}
        icon={place.online !== null ? "cloud" : here ? "laptop" : "drive"}
        beside={`${name} ${place.path}`}
        bad={!calm}
      />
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
        {place.problem !== null && !fixedAbove && (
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
          busy={leaving}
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
  const ago = useAgo();
  const trouble = troubleOf(view);
  // After a cancel, a sign-in that started from the top card takes all its steps away. The focus then
  // stays at the places.
  const root = useRef<HTMLDivElement>(null);
  const signIn = github.status?.state;
  const before = useRef(signIn);
  useEffect(() => {
    const ended = before.current === "code" || before.current === "failed";
    before.current = signIn;
    if (more && ended && signIn === "idle" && document.activeElement === document.body)
      root.current?.focus({ preventScroll: true });
  }, [signIn, more]);
  return (
    <div ref={root} tabIndex={-1} className="stack">
      {view.places.length > 0 && (
        <ul className="backups-places">
          {view.places.map((place) => (
            <PlaceRow
              key={place.id}
              place={place}
              onChange={onChange}
              onSignIn={github.connect}
              fixedAbove={more && trouble?.kind === "place" && trouble.place.id === place.id}
              shown={more ? lastShown(view, ago) : null}
              leaving={tasks.leaving.includes(place.id)}
              onRemove={() => {
                tasks.remove(place);
              }}
            />
          ))}
        </ul>
      )}
      {tasks.error}
      {more && !needsFirstPlace(view) && (
        <>
          <div className="actions">
            <Button icon="folder-plus" busy={tasks.adding} onClick={tasks.pick}>
              {t("addPlace")}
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
