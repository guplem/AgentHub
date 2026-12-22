import { useState, type ReactNode } from "react";
import { z } from "zod";
import { devicesChanged, PairedDevice } from "../../../shared/remote.ts";
import { api, useApi } from "../../app/api.ts";
import { useEvent } from "../../app/events.tsx";
import { useT } from "../../app/i18n/index.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { Link } from "../../app/router.tsx";
import { Button, Card, Dialog, Icon, useToast } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";

const Devices = z.array(PairedDevice);

function RemoveDialog({
  device,
  onDone,
}: {
  readonly device: PairedDevice;
  readonly onDone: () => void;
}): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const remove = (): void => {
    setBusy(true);
    api.delete(`/api/remote/devices/${encodeURIComponent(device.id)}`, z.undefined()).then(
      () => {
        toast.show("success", t("devicesRemoved"));
        onDone();
      },
      () => {
        toast.show("error", t("devicesRemoveFailed"));
        onDone();
      },
    );
  };
  return (
    <Dialog
      open
      onClose={onDone}
      title={t("devicesRemoveTitle")}
      actions={
        <>
          <Button variant="secondary" disabled={busy} onClick={onDone}>
            {t("devicesCancel")}
          </Button>
          <Button variant="danger" icon="trash" busy={busy} onClick={remove}>
            {t("devicesRemoveConfirm")}
          </Button>
        </>
      }
    >
      <div className="stack">
        <p>{t("devicesRemoveText", { label: device.label })}</p>
        {device.current && <p>{t("devicesRemoveThis")}</p>}
      </div>
    </Dialog>
  );
}

// The paired devices, with a remove action. Settings and the setup embed it.
export function DevicesList(): ReactNode {
  const t = useT(messages);
  const { language } = usePreferences();
  const devices = useApi("/api/remote/devices", Devices);
  const [removing, setRemoving] = useState<PairedDevice | null>(null);
  useEvent(devicesChanged, devices.reload);
  const date = (iso: string): string =>
    new Date(iso).toLocaleDateString(language, { day: "numeric", month: "long", year: "numeric" });
  if (devices.error !== null) return <p role="alert">{t("devicesLoadFailed")}</p>;
  if (devices.data === undefined) return null;
  if (devices.data.length === 0) return <p className="page__note">{t("devicesEmpty")}</p>;
  return (
    <>
      <ul className="remote-devices">
        {devices.data.map((device) => (
          <li key={device.id} className="remote-devices__item">
            <span className="remote-devices__icon">
              <Icon name="smartphone" />
            </span>
            <span className="remote-devices__text">
              <span className="remote-devices__label">{device.label}</span>
              <span className="remote-devices__meta">
                {device.current ? t("devicesThis") : t("devicesAdded", { date: date(device.createdAt) })}
              </span>
            </span>
            <Button
              iconOnly
              variant="ghost"
              icon="trash"
              label={t("devicesRemove", { label: device.label })}
              onClick={() => {
                setRemoving(device);
              }}
            />
          </li>
        ))}
      </ul>
      {removing !== null && (
        <RemoveDialog
          device={removing}
          onDone={() => {
            setRemoving(null);
            devices.reload();
          }}
        />
      )}
    </>
  );
}

export function DevicesPage(): ReactNode {
  const t = useT(messages);
  return (
    <section className="page">
      <Link to="/connect" className="page__back">
        <Icon name="chevron-left" size={18} />
        {t("devicesBack")}
      </Link>
      <h1 className="page__title">{t("devicesTitle")}</h1>
      <Card>
        <div className="stack">
          <p className="page__note">{t("devicesIntro")}</p>
          <DevicesList />
          <div>
            <Link to="/connect" className="ui-button ui-button--primary ui-button--md">
              <Icon name="plus" size={20} />
              <span className="ui-button__text">{t("devicesMore")}</span>
            </Link>
          </div>
        </div>
      </Card>
    </section>
  );
}
