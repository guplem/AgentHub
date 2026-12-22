import { useEffect, useRef, useState, type ReactNode } from "react";
import type { BackupsView, GitHubStatus } from "../../../shared/backups.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Card, CopyButton, Icon, Spinner } from "../../app/ui/index.ts";
import { githubMessages } from "./github-messages.ts";
import { useGitHub, type GitHubLogin } from "./use-github.ts";

const signUp = "https://github.com/signup";

function OpenLink({ to, label }: { readonly to: string; readonly label: string }): ReactNode {
  return (
    <a href={to} target="_blank" rel="noreferrer" className="ui-button ui-button--primary ui-button--md">
      <Icon name="external-link" size={20} />
      <span className="ui-button__text">{label}</span>
    </a>
  );
}

function Busy({ text }: { readonly text: string }): ReactNode {
  return (
    <p className="backups-looking" role="status">
      <Spinner decorative /> {text}
    </p>
  );
}

// The code in large type, and the way to the page where the person types it.
function Code({
  status,
  onCancel,
}: {
  readonly status: GitHubStatus;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT(githubMessages);
  const code = status.code ?? "";
  const shown = useRef<HTMLDivElement>(null);
  // The button that asked for it may be at the top of the page.
  useEffect(() => {
    shown.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div className="stack" ref={shown}>
      <h3 className="page__heading">{t("codeTitle")}</h3>
      <p>{t("codeText")}</p>
      <p className="backups-code" translate="no">
        {code}
      </p>
      <div className="backups-actions">
        {status.link !== null && <OpenLink to={status.link} label={t("openGitHub")} />}
        <CopyButton text={code} />
      </div>
      <p className="page__note">{t("codeAccess")}</p>
      <Busy text={t("waiting")} />
      <div>
        <Button variant="ghost" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </div>
  );
}

// The way to GitHub, one step at a time, also for a person with no account.
export function GitHubConnect({ login }: { readonly login: GitHubLogin }): ReactNode {
  const t = useT(githubMessages);
  const [making, setMaking] = useState(false);
  const { status, connect, cancel } = login;
  if (status === undefined) return <Spinner />;
  switch (status.state) {
    case "not-ready":
      return <p className="page__note">{t("notReady")}</p>;
    case "starting":
      return <Busy text={t("starting")} />;
    case "finishing":
      return <Busy text={t("finishing")} />;
    case "code":
      return <Code status={status} onCancel={cancel} />;
    case "failed":
      return (
        <div className="stack" role="alert">
          <p className="backups-place__bad">{t("failedTitle")}</p>
          <p>{t(`problem-${status.problem ?? "failed"}`)}</p>
          <div className="backups-actions">
            <Button variant="primary" icon="refresh" onClick={connect}>
              {t("retry")}
            </Button>
            <Button variant="ghost" onClick={cancel}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      );
    case "idle":
      break;
  }
  if (making)
    return (
      <div className="stack">
        <h3 className="page__heading">{t("makeTitle")}</h3>
        <p>{t("makeText")}</p>
        <OpenLink to={signUp} label={t("makeOpen")} />
        <div className="backups-actions">
          <Button
            icon="check"
            onClick={() => {
              setMaking(false);
              connect();
            }}
          >
            {t("makeDone")}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setMaking(false);
            }}
          >
            {t("back")}
          </Button>
        </div>
      </div>
    );
  return (
    <div className="stack">
      <p>{t("what")}</p>
      <div className="backups-actions">
        <Button className="backups-github-start" onClick={connect}>
          {t("haveAccount")}
        </Button>
        <Button
          onClick={() => {
            setMaking(true);
          }}
        >
          {t("noAccount")}
        </Button>
      </div>
    </div>
  );
}

// True when the page should offer GitHub: it is not connected, or it asks for a new sign-in.
function offersGitHub(view: BackupsView, status: GitHubStatus | undefined): boolean {
  const place = view.places.find((each) => each.kind === "github");
  const asks = place?.problem === "signed-out" || place?.problem === "changed";
  return place === undefined || (asks && status !== undefined && status.state !== "idle");
}

// GitHub as one more place. It hides once it is connected: then it is in the list of places.
export function GitHubOffer({
  view,
  login,
}: {
  readonly view: BackupsView;
  readonly login: GitHubLogin;
}): ReactNode {
  const t = useT(githubMessages);
  if (!offersGitHub(view, login.status)) return null;
  return (
    <div className="stack">
      <h2 className="page__heading">{t("title")}</h2>
      <GitHubConnect login={login} />
    </div>
  );
}

// The way to GitHub for the setup. Null while this version has no way to sign in, or once it is
// connected.
export function useGitHubSetup(view: BackupsView | undefined): ReactNode {
  const login = useGitHub();
  if (view === undefined || login.status === undefined || login.status.state === "not-ready") return null;
  if (!offersGitHub(view, login.status)) return null;
  return (
    <Card>
      <GitHubOffer view={view} login={login} />
    </Card>
  );
}
