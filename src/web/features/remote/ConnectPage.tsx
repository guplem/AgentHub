import { type ReactNode } from "react";
import { HelpLink } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Button, Card, EmptyState, Icon } from "../../app/ui/index.ts";
import { connectMessages } from "./connect-messages.ts";
import { DevicesPage } from "./Devices.tsx";
import { InstallHelp } from "./InstallHelp.tsx";
import { NotificationsSwitch } from "./NotificationsSwitch.tsx";
import { AddressBlock, OpenOnDevice } from "./OpenOnDevice.tsx";
import { phoneMessages } from "./phone-messages.ts";
import { PhoneSteps, RemoteSetup } from "./RemoteSetup.tsx";
import { isLocalPage } from "../../app/connection.ts";
import { useRemoteStatus } from "./use-remote-status.ts";

// "Other devices": the guided setup until remote access works, then the address with
// copy, share and a QR code, and the steps for the phone. On the computer, also its own address.
// Once the phone opens Agent Hub: put it on the home screen, and turn on notifications.
function OnThePhone(): ReactNode {
  const t = useT(phoneMessages);
  return (
    <>
      <Card>
        <div className="stack">
          <h2 className="page__heading">{t("installTitle")}</h2>
          <InstallHelp />
        </div>
      </Card>
      <Card>
        <div className="stack">
          <h2 className="page__heading">{t("pushTitle")}</h2>
          <NotificationsSwitch />
        </div>
      </Card>
    </>
  );
}

function Connect(): ReactNode {
  const t = useT(connectMessages);
  const remote = useRemoteStatus();
  const status = remote.status;
  const local = isLocalPage(location.hostname);
  if (remote.failed && status === undefined)
    return (
      <EmptyState
        icon="wifi-off"
        title={t("loadFailed")}
        actions={
          <Button variant="primary" onClick={remote.check}>
            {t("retry")}
          </Button>
        }
      />
    );
  if (status === undefined) return null;
  if (status.step !== "ready" || status.address === null)
    return (
      <>
        <p className="page__note">{t("setupIntro")}</p>
        <RemoteSetup remote={remote} />
      </>
    );
  return (
    <>
      {local && <PhoneSteps status={status} />}
      <OpenOnDevice address={status.address} />
      <p className="page__note">{t("notOpening")}</p>
      <div className="actions remote-actions">
        <Link to="/connect/devices" className="ui-button ui-button--ghost ui-button--md">
          <Icon name="smartphone" size={20} />
          <span className="ui-button__text">{t("devices")}</span>
        </Link>
      </div>
      <OnThePhone />
      {local && (
        <Card>
          <div className="stack">
            <h2 className="page__heading">{t("localTitle")}</h2>
            <AddressBlock address={status.localAddress} qr={false} />
          </div>
        </Card>
      )}
    </>
  );
}

export function ConnectPage({ rest }: { readonly rest: string }): ReactNode {
  const t = useT(connectMessages);
  if (rest === "/devices") return <DevicesPage />;
  return (
    <section className="page">
      <h1 className="page__title">{t("title")}</h1>
      <Connect />
      <HelpLink topic="phone" />
    </section>
  );
}
