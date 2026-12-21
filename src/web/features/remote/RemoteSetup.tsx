import { type ReactNode } from "react";
import type { RemoteStatus } from "../../../shared/remote.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Card, Icon, Spinner, Steps } from "../../app/ui/index.ts";
import { connectMessages } from "./connect-messages.ts";
import { setupScreen, setupTotal } from "./setup-steps.ts";
import type { RemoteStatusApi } from "./use-remote-status.ts";

const downloadPage = "https://tailscale.com/download";

function LinkButton({ href, children }: { readonly href: string; readonly children: ReactNode }): ReactNode {
  return (
    <a className="ui-button ui-button--primary ui-button--md" href={href} target="_blank" rel="noreferrer">
      <Icon name="arrow-right" size={20} />
      <span className="ui-button__text">{children}</span>
    </a>
  );
}

function PhoneSteps({ status }: { readonly status: RemoteStatus }): ReactNode {
  const t = useT(connectMessages);
  return (
    <ol className="remote-steps">
      <li>{t("phoneInstall")}</li>
      <li>
        {status.account === null ? t("phoneSignIn") : t("phoneSignInAccount", { account: status.account })}
      </li>
      <li>{t("phoneSwitch")}</li>
    </ol>
  );
}

export { PhoneSteps };

// The guided setup of remote access: one step per screen, what to do on the computer, then on
// the phone. It moves on by itself when Tailscale changes. The setup wizard and settings embed it.
export function RemoteSetup({
  remote,
  phoneDone,
  onPhoneDone,
}: {
  readonly remote: RemoteStatusApi;
  readonly phoneDone: boolean;
  readonly onPhoneDone: () => void;
}): ReactNode {
  const t = useT(connectMessages);
  const status = remote.status;
  if (status === undefined) return <Spinner />;
  const { screen, number } = setupScreen(status.step, phoneDone);
  if (screen === "done") return null;
  const onPhone = screen === "phone";
  const titles = {
    install: t("installTitle"),
    start: t("startTitle"),
    sign_in: t("signInTitle"),
    https: t("httpsTitle"),
    failed: t("failedTitle"),
    phone: t("phoneTitle"),
  };
  return (
    <Card>
      <div className="stack remote-setup">
        <Steps current={number} total={setupTotal} title={onPhone ? t("onPhone") : t("onComputer")} />
        <span className="remote-pairing__icon">
          <Icon name={onPhone ? "smartphone" : "laptop"} size={32} />
        </span>
        <h2 className="page__heading">{titles[screen]}</h2>
        {screen === "install" && (
          <>
            <p>{t("installText")}</p>
            <div className="remote-actions">
              <LinkButton href={downloadPage}>{t("installOpen")}</LinkButton>
              <Button onClick={remote.check}>{t("installDone")}</Button>
            </div>
          </>
        )}
        {screen === "start" && (
          <>
            <p>{t("startText")}</p>
            <div className="remote-actions">
              <Button variant="primary" onClick={remote.check}>
                {t("startDone")}
              </Button>
            </div>
          </>
        )}
        {screen === "sign_in" && (
          <>
            <p>{t("signInText")}</p>
            <div className="remote-actions">
              {status.link === null ? (
                <Button variant="primary" busy={status.busy} onClick={remote.signIn}>
                  {t("signInGetLink")}
                </Button>
              ) : (
                <LinkButton href={status.link}>{t("signInOpen")}</LinkButton>
              )}
            </div>
          </>
        )}
        {screen === "https" && (
          <>
            <p>{t("httpsText")}</p>
            <div className="remote-actions">
              {status.link !== null && <LinkButton href={status.link}>{t("httpsOpen")}</LinkButton>}
              <Button onClick={remote.check}>{t("httpsDone")}</Button>
            </div>
          </>
        )}
        {screen === "failed" && (
          <div className="stack" role="alert">
            <p>{t("failedText")}</p>
            {status.problem !== null && (
              <p className="page__note">{t("failedDetail", { problem: status.problem })}</p>
            )}
            <div className="remote-actions">
              <Button variant="primary" onClick={remote.check}>
                {t("retry")}
              </Button>
            </div>
          </div>
        )}
        {screen === "phone" && (
          <>
            <PhoneSteps status={status} />
            <div className="remote-actions">
              <Button variant="primary" icon="check" onClick={onPhoneDone}>
                {t("phoneDone")}
              </Button>
            </div>
          </>
        )}
        {!onPhone && (
          <p className="remote-busy" role="status">
            <Spinner decorative />
            {t("live")}
          </p>
        )}
      </div>
    </Card>
  );
}
