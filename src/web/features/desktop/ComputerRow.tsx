import type { ReactNode } from "react";
import { DesktopSettingsView } from "../../../shared/desktop.ts";
import { UpdatesStatus } from "../../../shared/updates.ts";
import { useApi } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { Row } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";
import { updateLine } from "./update-text.ts";

function startKey(starts: boolean | null): "rowOther" | "rowStarts" | "rowByHand" {
  if (starts === null) return "rowOther";
  return starts ? "rowStarts" : "rowByHand";
}

// The line of the settings: whether Agent Hub starts with the computer, and before that a new version
// that only the person can install.
export function ComputerRow({ alert }: { readonly alert: boolean }): ReactNode {
  const t = useT(messages);
  const { data, error } = useApi("/api/desktop/settings", DesktopSettingsView);
  const updates = useApi("/api/updates/status", UpdatesStatus).data;
  const line = updates === undefined ? null : updateLine(updates, Date.now());
  const news = line === "available" ? "rowUpdate" : line === "failing" ? "rowNoUpdate" : null;
  const key = news ?? (data === undefined ? null : startKey(data.startsWithComputer));
  const awake = news === null && data?.keepAwake === true;
  const note = key === null ? null : t(key);
  return (
    <Row
      area="computer"
      to="/settings/computer"
      icon="laptop"
      title={t("title")}
      note={note !== null && awake ? t("rowAwake", { start: note }) : note}
      failed={error !== null}
      alert={alert}
    />
  );
}
