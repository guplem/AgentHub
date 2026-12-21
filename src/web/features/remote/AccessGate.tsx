import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AccessInfo, pairingRequiredCode } from "../../../shared/remote.ts";
import { api, onApiRefusal } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, EmptyState, Spinner } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";
import { PairingScreen } from "./PairingScreen.tsx";

type Gate = "checking" | "open" | "pairing" | "unreachable";

// Shows the app only to a device that may use it: the computer itself, or a paired device. Any
// other device sees the pairing screen instead.
export function AccessGate({ children }: { readonly children: ReactNode }): ReactNode {
  const t = useT(messages);
  const [gate, setGate] = useState<Gate>("checking");
  const check = useCallback(() => {
    setGate("checking");
    api.get("/api/remote/access", AccessInfo).then(
      (info) => {
        setGate(info.trusted ? "open" : "pairing");
      },
      () => {
        setGate("unreachable");
      },
    );
  }, []);
  useEffect(check, [check]);
  const opened = useCallback(() => {
    setGate("open");
  }, []);
  // A device removed while its page is open must pair again.
  useEffect(
    () =>
      onApiRefusal((error) => {
        if (error.code === pairingRequiredCode) setGate("pairing");
      }),
    [],
  );
  if (gate === "open") return children;
  if (gate === "pairing") return <PairingScreen onPaired={opened} />;
  return (
    <main className="remote-gate">
      {gate === "checking" ? (
        <p className="remote-busy" role="status">
          <Spinner decorative />
          {t("checking")}
        </p>
      ) : (
        <EmptyState
          icon="wifi-off"
          title={t("checkFailed")}
          actions={
            <Button variant="primary" icon="arrow-right" onClick={check}>
              {t("checkRetry")}
            </Button>
          }
        />
      )}
    </main>
  );
}
