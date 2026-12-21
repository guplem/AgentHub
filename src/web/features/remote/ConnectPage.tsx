import { useState, type ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Button, Card, EmptyState, Icon } from "../../app/ui/index.ts";
import { connectMessages } from "./connect-messages.ts";
import { DevicesPage } from "./Devices.tsx";
import { AddressBlock, OpenOnDevice } from "./OpenOnDevice.tsx";
import { PhoneSteps, RemoteSetup } from "./RemoteSetup.tsx";
import { useRemoteStatus } from "./use-remote-status.ts";

const phoneDoneKey = "agenthub.remote.phoneDone";

function readPhoneDone(): boolean {
  try {
    return localStorage.getItem(phoneDoneKey) === "yes";
  } catch {
    return false;
  }
}

// "Open on another device": the address, copy, share and a QR code once remote access works, and
// the guided setup until then. The local address is always there.
function Connect(): ReactNode {
  const t = useT(connectMessages);
  const remote = useRemoteStatus();
  const [phoneDone, setPhoneDone] = useState(readPhoneDone);
  const [phoneHelp, setPhoneHelp] = useState(false);
  const status = remote.status;
  const finishPhone = (): void => {
    try {
      localStorage.setItem(phoneDoneKey, "yes");
    } catch {
      // A private window keeps nothing; the step shows again next time.
    }
    setPhoneDone(true);
    setPhoneHelp(false);
  };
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
  const ready = status?.step === "ready" && status.address !== null;
  return (
    <>
      {ready && phoneDone ? (
        <OpenOnDevice address={status.address ?? ""} />
      ) : (
        <>
          {status?.step !== "ready" && <p className="page__note">{t("setupIntro")}</p>}
          <RemoteSetup remote={remote} phoneDone={phoneDone} onPhoneDone={finishPhone} />
        </>
      )}
      {ready && phoneDone && (
        <div className="remote-actions">
          <Button
            icon="smartphone"
            variant="ghost"
            onClick={() => {
              setPhoneHelp((open) => !open);
            }}
          >
            {t("phoneHelp")}
          </Button>
          <Link to="/connect/devices" className="ui-button ui-button--ghost ui-button--md">
            <Icon name="settings" size={20} />
            <span className="ui-button__text">{t("devices")}</span>
          </Link>
        </div>
      )}
      {phoneHelp && status !== undefined && (
        <Card>
          <PhoneSteps status={status} />
        </Card>
      )}
      {status !== undefined && (
        <Card>
          <div className="stack">
            <h2 className="page__heading">{t("localTitle")}</h2>
            <p className="page__note">{t("localText")}</p>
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
    </section>
  );
}
