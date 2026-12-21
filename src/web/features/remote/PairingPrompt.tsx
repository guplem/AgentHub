import { useEffect, useState, type ReactNode } from "react";
import { z } from "zod";
import { PairingRequest, pairingRequested, pairingSettled } from "../../../shared/remote.ts";
import { api } from "../../app/api.ts";
import { useEvent } from "../../app/events.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Button, Dialog, useToast } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";

const Pending = z.array(PairingRequest);

// On every trusted page: asks the person to allow a device that waits with a code.
export function PairingPrompt(): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const [requests, setRequests] = useState<readonly PairingRequest[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get("/api/remote/pairing", Pending).then(setRequests, () => undefined);
  }, []);
  useEvent(pairingRequested, (request) => {
    setRequests((current) => [...current.filter((entry) => entry.id !== request.id), request]);
  });
  useEvent(pairingSettled, ({ id }) => {
    setRequests((current) => current.filter((entry) => entry.id !== id));
  });
  // A code that ended leaves the screen by itself.
  const first = requests[0];
  useEffect(() => {
    if (first === undefined) return;
    const timer = setTimeout(
      () => {
        setRequests((current) => current.filter((entry) => entry.id !== first.id));
      },
      Math.max(0, Date.parse(first.expiresAt) - Date.now()),
    );
    return () => {
      clearTimeout(timer);
    };
  }, [first]);
  if (first === undefined) return null;
  const drop = (): void => {
    setRequests((current) => current.filter((entry) => entry.id !== first.id));
  };
  const answer = (choice: "allow" | "deny"): void => {
    setBusy(true);
    api
      .post(`/api/remote/pairing/${encodeURIComponent(first.id)}/answer`, { answer: choice }, z.undefined())
      .then(
        () => {
          if (choice === "allow") toast.show("success", t("promptAllowed"));
        },
        () => {
          toast.show("info", t("promptEnded"));
        },
      )
      .finally(() => {
        setBusy(false);
        drop();
      });
  };
  return (
    <Dialog
      open
      onClose={drop}
      title={t("promptTitle")}
      actions={
        <>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              answer("deny");
            }}
          >
            {t("promptDeny")}
          </Button>
          <Button
            variant="primary"
            icon="check"
            busy={busy}
            onClick={() => {
              answer("allow");
            }}
          >
            {t("promptAllow")}
          </Button>
        </>
      }
    >
      <div className="stack">
        <p>{t("promptText")}</p>
        <p className="remote-code__value" data-testid="prompt-code">
          {first.code}
        </p>
        <p className="page__note">{t("promptDevice", { label: first.label })}</p>
      </div>
    </Dialog>
  );
}
