import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AccessInfo } from "../../../shared/remote.ts";
import { api, onApiRefusal } from "../../app/api.ts";
import { isLocalPage } from "../../app/connection.ts";
import { useT } from "../../app/i18n/index.ts";
import { useNoAnswer } from "../../app/no-answer.ts";
import { Button, EmptyState, Spinner } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";
import { PairingScreen } from "./PairingScreen.tsx";

type Gate = "checking" | "open" | "pairing" | "unreachable";

// Shows the app only to a device that may use it: the computer itself, or a paired device. Any
// other device sees the pairing screen instead.
export function AccessGate({ children }: { readonly children: ReactNode }): ReactNode {
  const t = useT(messages);
  const here = isLocalPage(location.hostname);
  const noAnswer = useNoAnswer();
  const [gate, setGate] = useState<Gate>("checking");
  const [profile, setProfile] = useState<string | undefined>(undefined);
  const [removed, setRemoved] = useState(false);
  const check = useCallback(() => {
    api.get("/api/remote/access", AccessInfo).then(
      (info) => {
        setProfile(info.profile);
        setGate((current) => {
          if (!info.trusted && current === "open") setRemoved(true);
          return info.trusted ? "open" : "pairing";
        });
      },
      () => {
        setGate("unreachable");
      },
    );
  }, []);
  useEffect(check, [check]);
  // While the computer cannot be reached, ask again by itself, and at once when the phone wakes
  // or comes back online.
  useEffect(() => {
    if (gate !== "unreachable") return;
    const timer = setInterval(check, 5000);
    const now = (): void => {
      if (document.visibilityState === "visible") check();
    };
    window.addEventListener("online", now);
    document.addEventListener("visibilitychange", now);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", now);
      document.removeEventListener("visibilitychange", now);
    };
  }, [gate, check]);
  const opened = useCallback(() => {
    setGate("open");
  }, []);
  // A device removed while its page is open must pair again: any refusal asks once more.
  useEffect(
    () =>
      onApiRefusal((error) => {
        if (error.status === 401) check();
      }),
    [check],
  );
  if (gate === "open") return children;
  if (gate === "pairing") return <PairingScreen onPaired={opened} removed={removed} profile={profile} />;
  return (
    <main className="remote-gate">
      {gate === "checking" ? (
        <p className="remote-busy" role="status">
          <Spinner />
          {t("checking")}
        </p>
      ) : (
        <EmptyState
          icon="wifi-off"
          title={t(here ? "checkFailedHere" : "checkFailed")}
          {...(here ? { text: noAnswer } : {})}
          actions={
            <Button
              variant="primary"
              icon="arrow-right"
              onClick={() => {
                setGate("checking");
                check();
              }}
            >
              {t("checkRetry")}
            </Button>
          }
        />
      )}
    </main>
  );
}
