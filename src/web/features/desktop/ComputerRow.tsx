import type { ReactNode } from "react";
import { DesktopSettingsView } from "../../../shared/desktop.ts";
import { useApi } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { Row } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";

// The line of the settings: whether Agent Hub starts with the computer.
export function ComputerRow({ alert }: { readonly alert: boolean }): ReactNode {
  const t = useT(messages);
  const { data } = useApi("/api/desktop/settings", DesktopSettingsView);
  const starts = data?.startsWithComputer;
  const note =
    data === undefined
      ? null
      : starts === null
        ? t("rowOther")
        : t(starts === true ? "rowStarts" : "rowByHand");
  return (
    <Row area="computer" to="/settings/computer" icon="laptop" title={t("title")} note={note} alert={alert} />
  );
}
