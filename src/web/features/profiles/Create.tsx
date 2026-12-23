import { useState, type ReactNode } from "react";
import { minPassword, type Profile, type ProfilesView } from "../../../shared/profiles.ts";
import { useT } from "../../app/i18n/index.ts";
import { Link, useRouter } from "../../app/router.tsx";
import { Button, Card, Icon, Steps, TextField } from "../../app/ui/index.ts";
import { ProfileAvatar } from "./Avatar.tsx";
import { problemOf, profileActions } from "./data.ts";
import { messages } from "./messages.ts";
import { PasswordField } from "./PasswordField.tsx";
import { addressOf, leaveFor } from "./places.ts";
import { profilesPath } from "./Row.tsx";

type Step = "name" | "mine" | "password";

// The new profile, then what the person who creates it needs from now on: a name and maybe a password.
export function CreateProfile({ view }: { readonly view: ProfilesView }): ReactNode {
  const t = useT(messages);
  const { navigate } = useRouter();
  // The answers of this form change the view, so it keeps the questions that it began with.
  const [steps] = useState<readonly Step[]>(() => [
    "name",
    ...(view.current.name === null ? (["mine"] as const) : []),
    ...(view.current.hasPassword ? [] : (["password"] as const)),
  ]);
  const [index, setIndex] = useState(0);
  const [name, setName] = useState("");
  const [mine, setMine] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [made, setMade] = useState<Profile | null>(null);
  const step = steps[index] ?? "name";
  const last = index === steps.length - 1;

  const same = (a: string, b: string): boolean =>
    a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
  const names = [view.current, ...(view.others ?? [])].map((profile) => profile.name ?? "");

  const create = async (secret: string): Promise<void> => {
    setBusy(true);
    try {
      setMade(
        await profileActions.create({
          name: name.trim(),
          ...(steps.includes("mine") ? { mine: mine.trim() } : {}),
          ...(secret === "" ? {} : { password: secret }),
        }),
      );
    } catch (error) {
      setProblem(t(problemOf(error)));
    }
    setBusy(false);
  };
  const problemHere = (): string | null => {
    if (step === "password")
      return password.length < minPassword ? t("tooShort", { count: minPassword }) : null;
    const taken = step === "mine" ? same(name, mine) : names.some((other) => same(other, name));
    return taken ? t("name-taken") : null;
  };
  const next = async (): Promise<void> => {
    if (busy) return;
    const wrong = problemHere();
    setProblem(wrong);
    if (wrong !== null) return;
    if (last) await create(password);
    else setIndex(index + 1);
  };

  if (made !== null)
    return (
      <Card>
        <div className="stack">
          <div className="profile-made">
            <ProfileAvatar profile={made} size={56} />
            <h1 className="page__title">{t("madeTitle", { name: made.name ?? "" })}</h1>
          </div>
          <p>{t("madeText", { name: made.name ?? "" })}</p>
          <div className="actions">
            <Button
              variant="primary"
              icon="arrow-right"
              disabled={!made.open}
              onClick={() =>
                leaveFor(
                  { ...view.current, hasPassword: view.current.hasPassword || password !== "" },
                  addressOf(made, "/"),
                )
              }
            >
              {t("openOne", { name: made.name ?? "" })}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                navigate(profilesPath);
              }}
            >
              {t("stay")}
            </Button>
          </div>
        </div>
      </Card>
    );

  const text = { name: "stepNameText", mine: "stepMineText", password: "stepPasswordText" } as const;
  const title = { name: "stepName", mine: "stepMine", password: "stepPassword" } as const;
  return (
    <>
      <div className="page__top">
        {index === 0 ? (
          <Link to={profilesPath} className="page__top-back press" aria-label={t("back")}>
            <Icon name="chevron-left" />
          </Link>
        ) : (
          <Button
            variant="ghost"
            iconOnly
            icon="chevron-left"
            label={t("back")}
            onClick={() => {
              setProblem(null);
              setIndex(index - 1);
            }}
          />
        )}
        <h1 className="page__title">{t("createTitle")}</h1>
      </div>
      <Card>
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            void next();
          }}
        >
          {steps.length > 1 && <Steps current={index + 1} total={steps.length} title={t(title[step])} />}
          {steps.length === 1 && <h2 className="page__heading">{t(title[step])}</h2>}
          <p>{t(text[step])}</p>
          {step === "password" ? (
            <PasswordField
              key={step}
              autoFocus
              fresh
              label={t("password")}
              value={password}
              error={problem ?? undefined}
              onChange={(value) => {
                setPassword(value);
                setProblem(null);
              }}
            />
          ) : (
            <TextField
              key={step}
              autoFocus
              label={t(step === "name" ? "nameLabel" : "mineLabel")}
              maxLength={30}
              autoComplete="off"
              value={step === "name" ? name : mine}
              {...(problem === null ? {} : { error: problem })}
              onChange={(event) => {
                (step === "name" ? setName : setMine)(event.target.value);
                setProblem(null);
              }}
            />
          )}
          {step === "password" && <p className="page__note">{t("passwordHonest")}</p>}
          <div className="actions">
            <Button
              variant="primary"
              type="submit"
              busy={busy}
              disabled={step === "password" ? password === "" : (step === "name" ? name : mine).trim() === ""}
            >
              {t(step === "password" ? "withPassword" : last ? "create" : "next")}
            </Button>
            {step === "password" && (
              <Button variant="ghost" disabled={busy} onClick={() => create("")}>
                {t("withoutPassword")}
              </Button>
            )}
          </div>
        </form>
      </Card>
    </>
  );
}
