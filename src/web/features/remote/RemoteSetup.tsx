import { useEffect, useRef, type ReactNode } from "react";
import type { RemoteStatus, RemoteStep } from "../../../shared/remote.ts";
import { useT } from "../../app/i18n/index.ts";
import {
  Button,
  CopyButton,
  Disclosure,
  Icon,
  Loading,
  Spinner,
  StepCard,
  Steps,
  StepTitle,
} from "../../app/ui/index.ts";
import { connectMessages } from "./connect-messages.ts";
import { messages } from "./messages.ts";
import { phoneStepNumber, setupTotal, stepNumber } from "./setup-steps.ts";
import type { RemoteStatusApi } from "./use-remote-status.ts";

const downloadPage = "https://tailscale.com/download";
type SetupStep = Exclude<RemoteStep, "ready">;

// A command, the same in every language.
const operatorCommand = "sudo tailscale set --operator=$USER";

function LinkButton({ href, children }: { readonly href: string; readonly children: ReactNode }): ReactNode {
  return (
    <a className="ui-button ui-button--primary ui-button--md" href={href} target="_blank" rel="noreferrer">
      <Icon name="arrow-right" size={20} />
      <span className="ui-button__text">{children}</span>
    </a>
  );
}

function Detail({ status }: { readonly status: RemoteStatus }): ReactNode {
  const t = useT(connectMessages);
  if (status.problem === null) return null;
  return (
    <Disclosure label={t("failedDetail")}>
      <p className="page__note">{status.problem}</p>
    </Disclosure>
  );
}

// Tailscale refuses Agent Hub: how to give the permission comes first. The line for the Terminal
// shows only where Agent Hub runs on Linux.
function Permission({ hint }: { readonly hint: "operator" | "account" }): ReactNode {
  const t = useT(connectMessages);
  return (
    <>
      <p>{t(hint === "operator" ? "permissionWhy" : "accountWhy")}</p>
      {hint === "operator" ? (
        <ol className="remote-steps">
          <li>{t("operatorOpen")}</li>
          <li>
            {t("operatorPaste")}
            <span className="remote-command">
              <code>{operatorCommand}</code>
              <CopyButton text={operatorCommand} size="sm" />
            </span>
          </li>
          <li>{t("operatorPassword")}</li>
        </ol>
      ) : (
        <ol className="remote-steps">
          <li>{t("accountOpen")}</li>
          <li>{t("accountOut")}</li>
          <li>{t("accountIn")}</li>
        </ol>
      )}
    </>
  );
}

// What came of the last press: nothing new, and what to do then.
function LookResult({
  remote,
  step,
}: {
  readonly remote: RemoteStatusApi;
  readonly step: SetupStep;
}): ReactNode {
  const t = useT(connectMessages);
  const shown = useRef<HTMLParagraphElement>(null);
  // On a small screen it comes below the edge, and the press would seem to do nothing.
  useEffect(() => {
    shown.current?.scrollIntoView({ block: "nearest" });
  }, [remote.look]);
  if (remote.look !== "same" && remote.look !== "failed") return null;
  return (
    <p className="remote-look" role="status" ref={shown}>
      <Icon name="info" size={20} />
      {t(remote.look === "failed" ? "lookFailed" : `same-${remote.status?.hint === null ? step : "failed"}`)}
    </p>
  );
}

// The steps on the phone, numbered as the last step of the setup.
export function PhoneSteps({ status }: { readonly status: RemoteStatus }): ReactNode {
  return (
    <StepCard>
      <PhoneList status={status} />
    </StepCard>
  );
}

export function PhoneList({ status }: { readonly status: RemoteStatus }): ReactNode {
  const t = useT(connectMessages);
  return (
    <div className="stack">
      <Steps current={phoneStepNumber} total={setupTotal} />
      <StepTitle>{t("phoneTitle")}</StepTitle>
      <ol className="remote-steps">
        <li>{t("phoneInstall")}</li>
        <li>
          {status.account === null ? t("phoneSignIn") : t("phoneSignInAccount", { account: status.account })}
        </li>
        <li>{t("phoneConnected")}</li>
        <li>{t("phoneOpen")}</li>
      </ol>
    </div>
  );
}

// The guided setup of remote access on the computer: one step per screen. It moves on by itself
// when Tailscale changes. The setup wizard and settings embed it; it shows nothing once ready.
export function RemoteSetup({ remote }: { readonly remote: RemoteStatusApi }): ReactNode {
  const t = useT(connectMessages);
  const tBase = useT(messages);
  const status = remote.status;
  if (status === undefined) return <Loading what="devices" />;
  const step = status.step;
  if (step === "ready") return null;
  const looking = remote.look === "looking";
  // A press that asks Tailscale again.
  const again = (label: string, primary = false): ReactNode => (
    <Button variant={primary ? "primary" : "secondary"} busy={looking} onClick={remote.check}>
      {looking ? t("looking") : label}
    </Button>
  );
  const { hint } = status;
  const titles = {
    install: t("installTitle"),
    start: t("startTitle"),
    sign_in: t("signInTitle"),
    https: t("httpsTitle"),
    failed: t("failedTitle"),
  };
  return (
    <StepCard>
      <div className="stack remote-setup">
        {status.broken && (
          <div className="remote-broken" role="note">
            <p>{tBase("brokenText")}</p>
            <Button size="sm" variant="ghost" onClick={remote.forget}>
              {tBase("brokenForget")}
            </Button>
          </div>
        )}
        <Steps current={stepNumber(step)} total={setupTotal} />
        <StepTitle>
          {hint === null ? titles[step] : t(hint === "operator" ? "permissionTitle" : "accountTitle")}
        </StepTitle>
        {step === "install" && (
          <>
            <p>{t("installText")}</p>
            <div className="actions remote-actions">
              <LinkButton href={downloadPage}>{t("installOpen")}</LinkButton>
              {again(t("installDone"))}
            </div>
          </>
        )}
        {step === "start" && (
          <>
            <p>{t("startText")}</p>
            <div className="actions remote-actions">{again(t("startDone"), true)}</div>
          </>
        )}
        {step === "sign_in" && hint === null && (
          <>
            <p>{t("signInText")}</p>
            {status.problem !== null && (
              <div className="stack" role="alert">
                <p>{t("signInFailed")}</p>
                <Detail status={status} />
              </div>
            )}
            <div className="actions remote-actions">
              {status.link === null ? (
                <Button variant="primary" busy={status.busy} onClick={remote.signIn}>
                  {t("signInGetLink")}
                </Button>
              ) : (
                <LinkButton href={status.link}>{t("signInOpen")}</LinkButton>
              )}
              {again(t("signInDone"))}
            </div>
          </>
        )}
        {step === "https" && (
          <>
            <p>{t("httpsText")}</p>
            <div className="actions remote-actions">
              {status.link !== null && <LinkButton href={status.link}>{t("httpsOpen")}</LinkButton>}
              {again(t("httpsDone"))}
            </div>
          </>
        )}
        {hint !== null && (
          <>
            <Permission hint={hint} />
            <div className="actions remote-actions">
              {step === "sign_in" ? (
                <Button variant="primary" busy={status.busy} onClick={remote.signIn}>
                  {t("permissionDone")}
                </Button>
              ) : (
                again(t("permissionDone"), true)
              )}
            </div>
          </>
        )}
        {step === "failed" && hint === null && (
          <div className="stack" role="alert">
            <p>{t("failedText")}</p>
            <div className="actions remote-actions">{again(t("retry"), true)}</div>
          </div>
        )}
        <LookResult remote={remote} step={step} />
        {hint !== null && <p className="page__note">{t("permissionHelp")}</p>}
        {(hint !== null || step === "failed") && <Detail status={status} />}
        {step !== "failed" && hint === null && remote.look === "idle" && (
          <p className="remote-busy" role="status">
            <Spinner />
            {t("live")}
          </p>
        )}
      </div>
    </StepCard>
  );
}
