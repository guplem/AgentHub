import { type ReactNode } from "react";
import { HelpLink } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Button, Card, Disclosure, EmptyState, Icon } from "../../app/ui/index.ts";
import { OwnNote } from "../profiles/index.tsx";
import { connectMessages } from "./connect-messages.ts";
import { DevicesPage } from "./Devices.tsx";
import { InstallHelp } from "./InstallHelp.tsx";
import { NotificationsSwitch } from "./NotificationsSwitch.tsx";
import { OpenOnDevice, SmallAddress } from "./OpenOnDevice.tsx";
import { phoneMessages } from "./phone-messages.ts";
import { PhoneList, RemoteSetup } from "./RemoteSetup.tsx";
import { DeviceListRow } from "./Rows.tsx";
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
        <DeviceListRow />
      </>
    );
  return (
    <>
      <OpenOnDevice address={status.address}>
        {local ? <PhoneList status={status} /> : undefined}
      </OpenOnDevice>
      {/* On the computer, the third step says it already. */}
      {!local && <p className="page__note">{t("notOpening")}</p>}
      <DeviceListRow />
      {local ? (
        <Card>
          <Disclosure label={t("addIcon")}>
            <InstallHelp />
          </Disclosure>
          <Disclosure label={t("localTitle")}>
            <SmallAddress address={status.localAddress} />
          </Disclosure>
        </Card>
      ) : (
        <OnThePhone />
      )}
    </>
  );
}

export function ConnectPage({ rest }: { readonly rest: string }): ReactNode {
  const t = useT(connectMessages);
  if (rest === "/devices") return <DevicesPage />;
  return (
    <section className="page">
      <Link to="/settings" className="page__back">
        <Icon name="chevron-left" size={18} />
        {t("back")}
      </Link>
      <h1 className="page__title">{t("title")}</h1>
      <OwnNote />
      <Connect />
      <HelpLink topic="phone" />
    </section>
  );
}
