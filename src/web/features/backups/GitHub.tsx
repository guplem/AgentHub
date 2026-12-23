import { useEffect, useRef, useState, type ReactNode } from "react";
import type { BackupsView, GitHubStatus } from "../../../shared/backups.ts";
import { useT } from "../../app/i18n/index.ts";
import {
  Button,
  CopyButton,
  Disclosure,
  Icon,
  Loading,
  Spinner,
  StepTitle,
  type Press,
} from "../../app/ui/index.ts";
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
      <Spinner /> {text}
    </p>
  );
}

// The title of one step: of the whole screen, or a small one inside another step.
function Title({ main, children }: { readonly main: boolean; readonly children: string }): ReactNode {
  return main ? <StepTitle>{children}</StepTitle> : <h3 className="page__heading">{children}</h3>;
}

// The code in large type, and the way to the page where the person types it.
function Code({
  main,
  status,
  onCancel,
}: {
  readonly main: boolean;
  readonly status: GitHubStatus;
  readonly onCancel: Press;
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
      <Title main={main}>{t("codeTitle")}</Title>
      <p>{t("codeText")}</p>
      <p className="backups-code" translate="no">
        {code}
      </p>
      <div className="actions backups-actions">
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
export function GitHubConnect({
  login,
  title,
  later,
}: {
  readonly login: GitHubLogin;
  // The title of the screen or the card. Each step with its own title takes its place.
  readonly title?: string;
  // One more answer to the first question, such as "Not now".
  readonly later?: ReactNode;
}): ReactNode {
  const t = useT(githubMessages);
  const [making, setMaking] = useState(false);
  const { status, connect, cancel } = login;
  // After a cancel its button is gone, so the focus goes back to where the sign-in starts.
  const start = useRef<HTMLDivElement>(null);
  const before = useRef(status?.state);
  useEffect(() => {
    const ended = before.current === "code" || before.current === "failed";
    before.current = status?.state;
    if (ended && status?.state === "idle" && document.activeElement === document.body)
      start.current?.querySelector("button")?.focus();
  }, [status?.state]);
  const head = title === undefined ? null : <StepTitle>{title}</StepTitle>;
  if (status === undefined) return <Loading what="github" />;
  switch (status.state) {
    case "not-ready":
      return (
        <div className="stack">
          {head}
          <p className="page__note">{t("notReady")}</p>
        </div>
      );
    case "starting":
      return (
        <div className="stack">
          {head}
          <Busy text={t("starting")} />
        </div>
      );
    case "finishing":
      return (
        <div className="stack">
          {head}
          <Busy text={t("finishing")} />
        </div>
      );
    case "code":
      return <Code main={title !== undefined} status={status} onCancel={cancel} />;
    case "failed":
      return (
        <div className="stack" role="alert">
          {head}
          <p className="backups-place__bad">{t("failedTitle")}</p>
          <p>{t(`problem-${status.problem ?? "failed"}`)}</p>
          <div className="actions backups-actions">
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
        <Title main={title !== undefined}>{t("makeTitle")}</Title>
        <p>{t("makeText")}</p>
        <OpenLink to={signUp} label={t("makeOpen")} />
        <div className="actions backups-actions">
          <Button
            icon="check"
            onClick={async () => {
              await connect();
              setMaking(false);
            }}
          >
            {t("makeDone")}
          </Button>
          <Button
            variant="ghost"
            icon="chevron-left"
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
      {head}
      <p>{t("what")}</p>
      <div ref={start} className="actions backups-actions">
        <Button variant="primary" className="backups-github-start" onClick={connect}>
          {t("haveAccount")}
        </Button>
        <Button
          onClick={() => {
            setMaking(true);
          }}
        >
          {t("noAccount")}
        </Button>
        {later}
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

// GitHub as one more place, behind one line, because most people need no second one. It hides once it
// is connected: then it is in the list of places.
export function GitHubOffer({
  view,
  login,
}: {
  readonly view: BackupsView;
  readonly login: GitHubLogin;
}): ReactNode {
  const t = useT(githubMessages);
  const state = login.status?.state;
  if (state === undefined || state === "not-ready" || !offersGitHub(view, login.status)) return null;
  return (
    <Disclosure label={t("title")} open={state !== "idle"}>
      <GitHubConnect login={login} />
    </Disclosure>
  );
}

export interface GitHubQuestion {
  // Null while this version has no way to sign in, or once GitHub is connected.
  readonly screen: ReactNode;
  // A sign-in runs or has failed, so it needs its screen now.
  readonly joining: boolean;
  // For a place that asks to sign in again.
  readonly login: GitHubLogin;
}

// The question about GitHub for the setup, with more answers in `later`.
export function useGitHubSetup(view: BackupsView | undefined, later: ReactNode): GitHubQuestion {
  const t = useT(githubMessages);
  const login = useGitHub();
  const state = login.status?.state;
  if (view === undefined || state === undefined || state === "not-ready" || !offersGitHub(view, login.status))
    return { screen: null, joining: false, login };
  return {
    screen: <GitHubConnect login={login} title={t("title")} later={later} />,
    joining: state !== "idle",
    login,
  };
}
