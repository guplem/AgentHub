import type { ReactNode } from "react";
import type { BackupsView } from "../../../shared/backups.ts";
import { useT } from "../../app/i18n/index.ts";
import { Card, Icon, Progress, Spinner } from "../../app/ui/index.ts";
import { useAgo } from "./data.ts";
import { messages } from "./messages.ts";
import { copyingNow, tones } from "./words.ts";

// How the backups are, at a glance.
export function StateLine({ view }: { readonly view: BackupsView }): ReactNode {
  const t = useT(messages);
  const ago = useAgo();
  const { tone, icon } = tones[view.state];
  const copying = view.state === "copying" ? copyingNow(view) : null;
  const last = view.lastCopyAt === null ? null : t("lastCopy", { when: ago(view.lastCopyAt) });
  return (
    <div className="backups-state" data-state={view.state}>
      <span className={`backups-state__icon backups-state__icon--${tone}`}>
        {view.state === "copying" ? <Spinner size={26} decorative /> : <Icon name={icon} size={28} />}
      </span>
      <div className="backups-state__text">
        <p className="backups-state__title" role="status">
          {t(`state-${view.state}`)}
        </p>
        {view.state === "safe" && last !== null && <p className="page__note">{last}</p>}
        {view.state !== "safe" && <p className="page__note">{t(`text-${view.state}`)}</p>}
        {copying !== null && copying.total > 0 && (
          <div className="backups-state__progress">
            <Progress
              value={copying.done / copying.total}
              label={t("copyingAgent", { agent: copying.agent })}
            />
            <p className="page__note">
              {t("copyingAgent", { agent: copying.agent })}
              {" · "}
              {t("copyingProgress", { done: copying.done, total: copying.total })}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function StateCard({ view }: { readonly view: BackupsView }): ReactNode {
  return (
    <Card>
      <StateLine view={view} />
    </Card>
  );
}
