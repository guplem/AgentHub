import { useState, type ReactNode } from "react";
import { isLocalPage } from "../../app/connection.ts";
import { useT } from "../../app/i18n/index.ts";
import { AddressBlock, PhoneSteps, RemoteSetup, useRemoteStatus } from "../remote/index.tsx";
import { messages } from "./messages.ts";
import { Ask, GoOn, LoadFailed, NotNow, type PartProps } from "./parts.tsx";

// Part 4: use it from the phone. The person starts it, so nobody meets Tailscale by surprise.
export function PhonePart({ settle }: PartProps): ReactNode {
  const t = useT(messages);
  const remote = useRemoteStatus();
  const [started, setStarted] = useState(false);
  const { status } = remote;
  const done = (): void => {
    settle("done");
  };
  const later = (
    <NotNow
      onPress={() => {
        settle("skipped");
      }}
    />
  );
  if (!isLocalPage(location.hostname))
    return (
      <Ask good title={t("phoneAwayTitle")}>
        <p>{t("phoneAwayText")}</p>
        <GoOn onPress={done} />
      </Ask>
    );
  if (status?.step === "ready")
    return (
      <div className="stack">
        <PhoneSteps status={status} />
        {status.address !== null && (
          <div className="setup-address">
            <AddressBlock address={status.address} qr quiet />
          </div>
        )}
        <div className="setup-actions">
          <GoOn onPress={done} label={t("phoneThere")} />
          {later}
        </div>
      </div>
    );
  if (!started)
    return (
      <Ask title={t("phoneTitle")}>
        <p>{t("phoneText")}</p>
        <div className="setup-actions">
          <GoOn
            label={t("phoneStart")}
            onPress={() => {
              setStarted(true);
            }}
          />
          {later}
        </div>
      </Ask>
    );
  if (remote.failed && status === undefined) return <LoadFailed onRetry={remote.check} />;
  return (
    <div className="stack">
      <RemoteSetup remote={remote} />
      {later}
    </div>
  );
}
