import type { ReactNode } from "react";
import { DesktopSettingsView } from "../../../shared/desktop.ts";
import { UpdatesStatus } from "../../../shared/updates.ts";
import { useApi } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { Row } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";
import { computerRowKeys } from "./row.ts";
import { updateLine } from "./update-text.ts";

// The line of the settings: whether Agent Hub starts with the computer, and before that a new version
// that only the person can install.
export function ComputerRow({ alert }: { readonly alert: boolean }): ReactNode {
  const t = useT(messages);
  const { data, error } = useApi("/api/desktop/settings", DesktopSettingsView);
  const updates = useApi("/api/updates/status", UpdatesStatus).data;
  const keys = computerRowKeys(data, updates === undefined ? null : updateLine(updates, Date.now()));
  const note = keys.length === 0 ? null : keys.map((key) => t(key)).join(" · ");
  return (
    <Row
      area="computer"
      to="/settings/computer"
      icon="laptop"
      title={t("title")}
      about={t("rowAbout")}
      note={note}
      failed={error !== null}
      alert={alert}
    />
  );
}
