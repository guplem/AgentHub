import { useState, type ReactNode } from "react";
import { z } from "zod";
import { directId, type Agent } from "../../../shared/agents.ts";
import { actionKinds } from "../../../shared/engine-events.ts";
import { api, useApi } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, useToast } from "../../app/ui/index.ts";
import { permissionMessages } from "./permissions-messages.ts";

const Remembered = z.object({ kinds: z.array(z.enum(actionKinds)) });

// What the agent may do without asking, after "Do not ask again", and one button to be asked again.
export function Permissions({ agent }: { readonly agent: Agent }): ReactNode {
  const t = useT(permissionMessages);
  const toast = useToast();
  const path =
    agent.id === directId
      ? "/api/chat-permissions"
      : `/api/engines/permissions/${encodeURIComponent(agent.id)}`;
  const { data, error, reload } = useApi(path, Remembered);
  const [busy, setBusy] = useState(false);
  if (data === undefined)
    return error === null ? null : (
      <div className="agents-permissions">
        <p role="alert">{t("loadFailed")}</p>
        <Button size="sm" icon="refresh" onClick={reload}>
          {t("retry")}
        </Button>
      </div>
    );
  const forget = (): void => {
    setBusy(true);
    api
      .delete(path, z.undefined())
      .then(
        () => {
          reload();
          toast.show("success", t("forgotten"));
        },
        () => {
          toast.show("error", t("forgetFailed"));
        },
      )
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <div className="agents-permissions">
      <p className="agents-settings__label">{t("title")}</p>
      {data.kinds.length === 0 ? (
        <p className="page__note">{t("nothing")}</p>
      ) : (
        <>
          <p className="page__note">{t("some")}</p>
          <ul className="agents-permissions__list">
            {data.kinds.map((kind) => (
              <li key={kind}>{t(kind)}</li>
            ))}
          </ul>
          <Button size="sm" busy={busy} onClick={forget}>
            {t("forget")}
          </Button>
        </>
      )}
    </div>
  );
}
