import type { ReactNode } from "react";
import { z } from "zod";
import { devicesChanged, PairedDevice } from "../../../shared/remote.ts";
import { useApi } from "../../app/api.ts";
import { useEvent } from "../../app/events.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Row } from "../../app/ui/index.ts";
import { connectMessages } from "./connect-messages.ts";
import { phoneMessages } from "./phone-messages.ts";
import { devicesRowKey } from "./row.ts";
import { usePush } from "./use-push.ts";
import { useRemoteStatus } from "./use-remote-status.ts";

// The line of the settings: how many other devices open Agent Hub.
export function DevicesRow({ alert }: { readonly alert: boolean }): ReactNode {
  const t = useT(connectMessages);
  const { status } = useRemoteStatus();
  const devices = useApi("/api/remote/devices", z.array(PairedDevice));
  useEvent(devicesChanged, devices.reload);
  const count = devices.data?.length;
  const note =
    status === undefined || count === undefined ? null : t(devicesRowKey(status, count), { count });
  return <Row area="devices" to="/connect" icon="smartphone" title={t("title")} note={note} alert={alert} />;
}

// The line of the settings: whether this device gets notifications.
export function NotificationsRow({ to }: { readonly to: string }): ReactNode {
  const t = useT(phoneMessages);
  const { support, on } = usePush();
  const note =
    support !== "ready"
      ? t(support === "unsupported" ? "rowNever" : "rowInstall")
      : on === null
        ? null
        : t(on ? "rowOn" : "rowOff");
  return <Row area="notifications" to={to} icon="bell" title={t("pushTitle")} note={note} />;
}
