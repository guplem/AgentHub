import { type ReactNode } from "react";
import type { RemoteStatus } from "../../../shared/remote.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Card, CopyButton, Disclosure, Icon, Spinner, Steps } from "../../app/ui/index.ts";
import { connectMessages } from "./connect-messages.ts";
import { messages } from "./messages.ts";
import { phoneStepNumber, setupTotal, stepNumber } from "./setup-steps.ts";
import type { RemoteStatusApi } from "./use-remote-status.ts";

const downloadPage = "https://tailscale.com/download";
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

// The help for one failure, behind one line each: the exact step on Linux, and what Tailscale said.
function Problem({ status }: { readonly status: RemoteStatus }): ReactNode {
  const t = useT(connectMessages);
  return (
    <>
      {status.hint === "operator" && (
        <Disclosure label={t("operatorLabel")}>
          <p>{t("operatorText")}</p>
          <code className="remote-command">{operatorCommand}</code>
          <div>
            <CopyButton text={operatorCommand} size="sm" />
          </div>
        </Disclosure>
      )}
      {status.problem !== null && (
        <Disclosure label={t("failedDetail")}>
          <p className="page__note">{status.problem}</p>
        </Disclosure>
      )}
    </>
  );
}

// The steps on the phone, numbered as the last step of the setup.
export function PhoneSteps({ status }: { readonly status: RemoteStatus }): ReactNode {
  const t = useT(connectMessages);
  return (
    <Card>
      <div className="stack">
        <Steps current={phoneStepNumber} total={setupTotal} />
        <h2 className="page__heading">{t("phoneTitle")}</h2>
        <ol className="remote-steps">
          <li>{t("phoneInstall")}</li>
          <li>
            {status.account === null
              ? t("phoneSignIn")
              : t("phoneSignInAccount", { account: status.account })}
          </li>
          <li>{t("phoneConnected")}</li>
          <li>{t("phoneOpen")}</li>
        </ol>
      </div>
    </Card>
  );
}

// The guided setup of remote access on the computer: one step per screen. It moves on by itself
// when Tailscale changes. The setup wizard and settings embed it; it shows nothing once ready.
export function RemoteSetup({ remote }: { readonly remote: RemoteStatusApi }): ReactNode {
  const t = useT(connectMessages);
  const tBase = useT(messages);
  const status = remote.status;
  if (status === undefined) return <Spinner />;
  const step = status.step;
  if (step === "ready") return null;
  const titles = {
    install: t("installTitle"),
    start: t("startTitle"),
    sign_in: t("signInTitle"),
    https: t("httpsTitle"),
    failed: t("failedTitle"),
  };
  return (
    <Card>
      <div className="stack remote-setup">
        {status.broken && (
          <div className="remote-broken" role="note">
            <p>{tBase("brokenText")}</p>
            <Button size="sm" variant="ghost" onClick={remote.forget}>
              {tBase("brokenForget")}
            </Button>
          </div>
        )}
        <Steps current={stepNumber(step)} total={setupTotal} title={t("onComputer")} />
        <span className="remote-pairing__icon">
          <Icon name="laptop" size={32} />
        </span>
        <h2 className="page__heading">{titles[step]}</h2>
        {step === "install" && (
          <>
            <p>{t("installText")}</p>
            <div className="remote-actions">
              <LinkButton href={downloadPage}>{t("installOpen")}</LinkButton>
              <Button onClick={remote.check}>{t("installDone")}</Button>
            </div>
          </>
        )}
        {step === "start" && (
          <>
            <p>{t("startText")}</p>
            <div className="remote-actions">
              <Button variant="primary" onClick={remote.check}>
                {t("startDone")}
              </Button>
            </div>
          </>
        )}
        {step === "sign_in" && (
          <>
            <p>{t("signInText")}</p>
            {(status.problem !== null || status.hint !== null) && (
              <div className="stack" role="alert">
                <p>{t(status.hint === "operator" ? "operatorWhy" : "signInFailed")}</p>
                <Problem status={status} />
              </div>
            )}
            <div className="remote-actions">
              {status.link === null ? (
                <Button variant="primary" busy={status.busy} onClick={remote.signIn}>
                  {t("signInGetLink")}
                </Button>
              ) : (
                <LinkButton href={status.link}>{t("signInOpen")}</LinkButton>
              )}
              <Button onClick={remote.check}>{t("signInDone")}</Button>
            </div>
          </>
        )}
        {step === "https" && (
          <>
            <p>{t("httpsText")}</p>
            <div className="remote-actions">
              {status.link !== null && <LinkButton href={status.link}>{t("httpsOpen")}</LinkButton>}
              <Button onClick={remote.check}>{t("httpsDone")}</Button>
            </div>
          </>
        )}
        {step === "failed" && (
          <div className="stack" role="alert">
            <p>{t(status.hint === "operator" ? "operatorWhy" : "failedText")}</p>
            <div className="remote-actions">
              <Button variant="primary" onClick={remote.check}>
                {t("retry")}
              </Button>
            </div>
            <Problem status={status} />
          </div>
        )}
        {step !== "failed" && (
          <p className="remote-busy" role="status">
            <Spinner decorative />
            {t("live")}
          </p>
        )}
      </div>
    </Card>
  );
}
