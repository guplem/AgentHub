import type { ReactNode } from "react";
import { z } from "zod";
import { devicesChanged, PairedDevice } from "../../../shared/remote.ts";
import { useApi } from "../../app/api.ts";
import { useEvent } from "../../app/events.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Row, Rows } from "../../app/ui/index.ts";
import { connectMessages } from "./connect-messages.ts";
import { phoneMessages } from "./phone-messages.ts";
import { devicesRowKey } from "./row.ts";
import { usePush } from "./use-push.ts";
import { useStatusOnly } from "./use-status.ts";

// One schema for good: a new one in each render would ask the computer again and again.
const Devices = z.array(PairedDevice);

function useDeviceCount(): { readonly count: number | undefined; readonly failed: boolean } {
  const devices = useApi("/api/remote/devices", Devices);
  useEvent(devicesChanged, devices.reload);
  return { count: devices.data?.length, failed: devices.error !== null };
}

// The way to the list of devices, for "Other devices". A lost phone must be easy to remove, also while
// nothing can connect.
export function DeviceListRow(): ReactNode {
  const t = useT(connectMessages);
  const { count, failed } = useDeviceCount();
  if (count === 0) return null;
  const note = count === undefined ? null : t(count === 1 ? "countOne" : "countMany", { count });
  return (
    <Rows>
      <Row to="/connect/devices" icon="smartphone" title={t("devices")} note={note} failed={failed} />
    </Rows>
  );
}

// The line of the settings: how many other devices may open Agent Hub.
export function DevicesRow({ alert }: { readonly alert: boolean }): ReactNode {
  const t = useT(connectMessages);
  const { status, failed } = useStatusOnly();
  const { count, failed: unread } = useDeviceCount();
  const note =
    status === undefined || count === undefined ? null : t(devicesRowKey(status, count), { count });
  return (
    <Row
      area="devices"
      to="/connect"
      icon="smartphone"
      title={t("title")}
      about={t("rowAbout")}
      note={note}
      failed={failed || unread}
      alert={alert}
    />
  );
}

// The line of the settings: whether this device gets notifications.
export function NotificationsRow({ to }: { readonly to: string }): ReactNode {
  const t = useT(phoneMessages);
  const { support, on, failed } = usePush();
  const note =
    support !== "ready"
      ? t(support === "unsupported" ? "rowNever" : "rowInstall")
      : on === null
        ? null
        : t(on ? "rowOn" : "rowOff");
  return (
    <Row
      area="notifications"
      to={to}
      icon="bell"
      title={t("pushTitle")}
      about={t("rowAbout")}
      note={note}
      failed={failed}
    />
  );
}
