import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Profile, ProfileAccess, ProfilesView } from "../../../shared/profiles.ts";
import { onApiRefusal } from "../../app/api.ts";
import { isLocalPage } from "../../app/connection.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Card, Disclosure, Icon } from "../../app/ui/index.ts";
import { ProfileAvatar } from "./Avatar.tsx";
import { passwordChosen, problemOf, profileActions } from "./data.ts";
import { messages } from "./messages.ts";
import { PasswordField } from "./PasswordField.tsx";
import { addressOf, doorOf, enterPath, leaveFor, whoPath, type Door } from "./places.ts";

// One person of the page that asks who is there. One that does not run says so, and offers the fix.
function Person({
  profile,
  own,
  onOwn,
  onMoved,
}: {
  readonly profile: Profile;
  readonly own: boolean;
  readonly onOwn: () => void;
  readonly onMoved: () => unknown;
}): ReactNode {
  const t = useT(messages);
  const [failed, setFailed] = useState(false);
  const inside = (
    <>
      <ProfileAvatar profile={profile} size={72} />
      <span className="profile-person__name">{profile.name}</span>
    </>
  );
  if (!profile.open)
    return (
      <li className="profile-person profile-person--away">
        {inside}
        <p className="page__note">{t(failed ? "failed" : "awayText")}</p>
        <Button
          size="sm"
          onClick={() =>
            profileActions.move(profile.id).then(onMoved, () => {
              setFailed(true);
            })
          }
        >
          {t("awayFix")}
        </Button>
      </li>
    );
  return (
    <li>
      {own ? (
        <button type="button" className="profile-person" onClick={onOwn}>
          {inside}
        </button>
      ) : (
        <a className="profile-person press" href={addressOf(profile, enterPath)}>
          {inside}
        </a>
      )}
    </li>
  );
}

function Who({
  view,
  onOwn,
  onMoved,
}: {
  readonly view: ProfilesView;
  readonly onOwn: () => void;
  readonly onMoved: () => unknown;
}): ReactNode {
  const t = useT(messages);
  const all = [view.current, ...(view.others ?? [])].sort((a, b) =>
    (a.name ?? "").localeCompare(b.name ?? ""),
  );
  return (
    <main className="profile-door">
      <h1 className="page__title">{t("whoTitle")}</h1>
      <ul className="profile-people">
        {all.map((profile) => (
          <Person
            key={profile.id}
            profile={profile}
            own={profile.id === view.current.id}
            onOwn={onOwn}
            onMoved={onMoved}
          />
        ))}
      </ul>
    </main>
  );
}

function Locked({ view, onOpen }: { readonly view: ProfilesView; readonly onOpen: () => void }): ReactNode {
  const t = useT(messages);
  const { current, several } = view;
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ReturnType<typeof problemOf> | null>(null);
  const enter = async (): Promise<void> => {
    if (busy || password === "") return;
    setBusy(true);
    try {
      await profileActions.unlock(password);
      onOpen();
    } catch (error) {
      setProblem(problemOf(error));
      setBusy(false);
    }
  };
  return (
    <main className="profile-door">
      <Card className="profile-door__card">
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            void enter();
          }}
        >
          <div className="profile-door__person">
            <ProfileAvatar profile={current} size={72} />
            <h1 className="page__title">{current.name ?? t("yourProfile")}</h1>
          </div>
          <PasswordField
            autoFocus
            label={t("password")}
            value={password}
            error={problem === null ? undefined : t(problem)}
            onChange={(value) => {
              setPassword(value);
              setProblem(null);
            }}
          />
          <Button variant="primary" type="submit" busy={busy} disabled={password === ""}>
            {t("enter")}
          </Button>
          {several && (
            <Button
              variant="ghost"
              icon="users"
              onClick={() => {
                location.assign(whoPath);
              }}
            >
              {t("anotherProfile")}
            </Button>
          )}
          <Disclosure label={t("forgot")}>
            <div className="stack">
              <p>{t("forgotPhone")}</p>
              <p>{t("forgotCommand")}</p>
              <code className="profile-command">agenthub password remove {current.name ?? ""}</code>
            </div>
          </Disclosure>
        </form>
      </Card>
    </main>
  );
}

// The address of a door is no page of the app, which reads the address once it shows.
function leaveDoor(): void {
  if ([whoPath, enterPath].includes(location.pathname)) history.replaceState(null, "", "/");
}

interface Gate {
  readonly door: Door;
  readonly access: ProfileAccess | null;
}
const open: Gate = { door: "open", access: null };

// On the computer itself, asks who is there and for the password, before the app shows anything. Another
// device goes through: its person allowed it from the inside.
export function ProfileGate({ children }: { readonly children: ReactNode }): ReactNode {
  const here = isLocalPage(location.hostname);
  const [gate, setGate] = useState<Gate | null>(here ? null : open);
  const look = useCallback(
    (first: boolean) =>
      profileActions.access().then(
        async (access) => {
          const door = access.local
            ? doorOf(first ? location.pathname : "/", access.locked, access.view)
            : "open";
          if (door === "open") leaveDoor();
          // Another person may be there: no other address leads around the question.
          else if (access.view.current.hasPassword && !access.locked)
            await profileActions.lock().catch(() => undefined);
          setGate({ door, access });
        },
        // The part behind this one says that Agent Hub does not answer.
        () => {
          setGate((before) => before ?? open);
        },
      ),
    [],
  );
  useEffect(() => {
    if (here) void look(true);
  }, [here, look]);
  // The profile closed, such as from another tab, or after Agent Hub started again.
  // One look at a time: its own refusal must not start the next one.
  const looking = useRef(false);
  useEffect(
    () =>
      onApiRefusal((error) => {
        if (!here || error.status !== 401 || looking.current) return;
        looking.current = true;
        void passwordChosen()
          .then(() => look(false))
          .finally(() => (looking.current = false));
      }),
    [here, look],
  );
  const enter = (): void => {
    leaveDoor();
    setGate(open);
  };
  if (gate === null) return null;
  if (gate.door === "open" || gate.access === null) return children;
  const { view } = gate.access;
  if (gate.door === "who")
    return (
      <Who
        view={view}
        onOwn={() => {
          if (view.current.hasPassword) setGate({ ...gate, door: "password" });
          else enter();
        }}
        onMoved={() => look(true)}
      />
    );
  return <Locked view={view} onOpen={enter} />;
}

// The person whose Agent Hub this is, at the foot of the menu, and the way to the others.
export function ProfileChip({ view }: { readonly view: ProfilesView }): ReactNode {
  const t = useT(messages);
  return (
    <a
      className="profile-chip press"
      href={whoPath}
      aria-label={`${t("change")}: ${view.current.name ?? ""}`}
      onClick={(event) => {
        event.preventDefault();
        void leaveFor(view.current, whoPath);
      }}
    >
      <ProfileAvatar profile={view.current} size={32} />
      <span className="profile-chip__text">
        <span className="profile-chip__name">{view.current.name}</span>
        <span className="page__note">{t("changeShort")}</span>
      </span>
      <Icon name="chevron-right" size={18} />
    </a>
  );
}
