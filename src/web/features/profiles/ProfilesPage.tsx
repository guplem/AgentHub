import { useState, type ReactNode } from "react";
import { mainProfile, minPassword, type Profile, type ProfilesView } from "../../../shared/profiles.ts";
import { useT } from "../../app/i18n/index.ts";
import { useNoAnswer } from "../../app/no-answer.ts";
import { Link, useRouter } from "../../app/router.tsx";
import {
  Button,
  Card,
  Dialog,
  Disclosure,
  Icon,
  Loading,
  Row,
  Rows,
  TextField,
  Toggle,
  useToast,
} from "../../app/ui/index.ts";
import { ProfileAvatar } from "./Avatar.tsx";
import { CreateProfile } from "./Create.tsx";
import { problemOf, profileActions, useProfiles } from "./data.ts";
import { messages } from "./messages.ts";
import { PasswordField } from "./PasswordField.tsx";
import { addressOf, enterPath, leaveFor, whoPath } from "./places.ts";
import { profilesPath } from "./Row.tsx";

type Asking = "name" | "password" | "remove" | null;

// A question with one field, for the name or the password.
function Ask({
  what,
  current,
  onClose,
}: {
  readonly what: "name" | "password";
  readonly current: Profile;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const [value, setValue] = useState(what === "name" ? (current.name ?? "") : "");
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const change = (text: string): void => {
    setValue(text);
    setProblem(undefined);
  };
  const save = async (): Promise<void> => {
    if (what === "password" && value.length < minPassword) {
      setProblem(t("tooShort", { count: minPassword }));
      return;
    }
    try {
      await (what === "name" ? profileActions.rename(value.trim()) : profileActions.setPassword(value));
      toast.show("success", t("saved"));
      onClose();
    } catch (error) {
      setProblem(t(problemOf(error)));
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={t(what === "name" ? "changeName" : "newPassword")}
      actions={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button variant="primary" disabled={value.trim() === ""} onClick={save}>
            {t("save")}
          </Button>
        </>
      }
    >
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (value.trim() !== "") void save();
        }}
      >
        {what === "name" ? (
          <TextField
            autoFocus
            label={t("mineLabel")}
            maxLength={30}
            value={value}
            {...(problem === undefined ? {} : { error: problem })}
            onChange={(event) => {
              change(event.target.value);
            }}
          />
        ) : (
          <>
            <PasswordField
              autoFocus
              fresh
              label={t("password")}
              value={value}
              error={problem}
              onChange={change}
            />
            <p className="page__note">{t("passwordHonest")}</p>
          </>
        )}
      </form>
    </Dialog>
  );
}

function RemoveDialog({ name, onClose }: { readonly name: string; readonly onClose: () => void }): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  return (
    <Dialog
      open
      onClose={onClose}
      title={t("removeTitle", { name })}
      actions={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            variant="danger"
            icon="trash"
            onClick={() =>
              profileActions.remove().then(
                (first) => {
                  location.replace(addressOf(first, whoPath));
                },
                (error: unknown) => {
                  toast.show("error", t(problemOf(error)));
                },
              )
            }
          >
            {t("removeConfirm")}
          </Button>
        </>
      }
    >
      <div className="stack">
        <p>{t("removeGoes")}</p>
        <p>{t("removeStays")}</p>
      </div>
    </Dialog>
  );
}

function Own({
  view,
  onAsk,
}: {
  readonly view: ProfilesView;
  readonly onAsk: (what: Asking) => void;
}): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const { current, several, others } = view;
  return (
    <Card>
      <div className="stack">
        {several && (
          <div className="profile-own">
            <ProfileAvatar profile={current} size={44} />
            <h2 className="page__heading">{current.name}</h2>
            <Button
              variant="ghost"
              size="sm"
              icon="pencil"
              onClick={() => {
                onAsk("name");
              }}
            >
              {t("changeName")}
            </Button>
          </div>
        )}
        <Toggle
          label={t("password")}
          description={t("passwordText")}
          checked={current.hasPassword}
          onChange={(on) => {
            if (on) onAsk("password");
            else
              profileActions.setPassword(null).catch(() => {
                toast.show("error", t("failed"));
              });
          }}
        />
        {current.hasPassword && (
          <div className="actions">
            {others !== null && (
              <Button icon="lock" onClick={() => leaveFor(current, several ? whoPath : enterPath)}>
                {t("lockNow")}
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => {
                onAsk("password");
              }}
            >
              {t("changePassword")}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

function Others({ view }: { readonly view: ProfilesView }): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const others = view.others ?? [];
  if (others.length === 0) return null;
  const open = (profile: Profile): void => {
    if (profile.open) {
      void leaveFor(view.current, addressOf(profile, enterPath));
      return;
    }
    profileActions.move(profile.id).catch((error: unknown) => {
      toast.show("error", t(problemOf(error)));
    });
  };
  return (
    <div className="stack profile-others">
      <h2 className="page__heading">{t("others")}</h2>
      <Rows>
        {others.map((profile) => (
          <Row
            key={profile.id}
            icon={{ picture: <ProfileAvatar profile={profile} /> }}
            title={profile.name ?? ""}
            note={profile.open ? t("open") : t("awayRow")}
            alert={!profile.open}
            onClick={() => {
              open(profile);
            }}
          />
        ))}
      </Rows>
    </div>
  );
}

function Page({ view }: { readonly view: ProfilesView }): ReactNode {
  const t = useT(messages);
  const { navigate } = useRouter();
  const [asking, setAsking] = useState<Asking>(null);
  const { current, several, others } = view;
  const close = (): void => {
    setAsking(null);
  };
  return (
    <>
      <p>{t(several ? "introSeveral" : "introAlone")}</p>
      {(several || current.hasPassword) && <Own view={view} onAsk={setAsking} />}
      <Others view={view} />
      {others === null ? (
        <p className="page__note">{t("useComputer")}</p>
      ) : (
        <Button
          variant={several ? "secondary" : "primary"}
          icon="plus"
          onClick={() => {
            navigate(`${profilesPath}/new`);
          }}
        >
          {t("createTitle")}
        </Button>
      )}
      <Card>
        <Disclosure label={t("whatIs")}>
          <div className="stack">
            <p>{t("whatOwn")}</p>
            <p>{t("whatShared")}</p>
            <p>{t("whatFiles")}</p>
            <p>{t("whatPlan")}</p>
          </div>
        </Disclosure>
      </Card>
      {others !== null && current.id !== mainProfile && (
        <Button
          variant="ghost"
          icon="trash"
          onClick={() => {
            setAsking("remove");
          }}
        >
          {t("remove")}
        </Button>
      )}
      {(asking === "name" || asking === "password") && (
        <Ask key={asking} what={asking} current={current} onClose={close} />
      )}
      {asking === "remove" && <RemoveDialog name={current.name ?? ""} onClose={close} />}
    </>
  );
}

export function ProfilesPage({ rest }: { readonly rest: string }): ReactNode {
  const t = useT(messages);
  const noAnswer = useNoAnswer();
  const { data, error, reload } = useProfiles();
  if (rest === "/new" && data !== undefined && data.others !== null)
    return (
      <section className="page">
        <CreateProfile view={data} />
      </section>
    );
  return (
    <section className="page">
      <Link to="/settings" className="page__back">
        <Icon name="chevron-left" size={18} />
        {t("settings")}
      </Link>
      <h1 className="page__title">{t("title")}</h1>
      {data !== undefined ? (
        <Page view={data} />
      ) : error === null ? (
        <Loading what="profiles" />
      ) : (
        <div className="stack">
          <p role="alert">{noAnswer}</p>
          <Button onClick={reload}>{t("retry")}</Button>
        </div>
      )}
    </section>
  );
}
