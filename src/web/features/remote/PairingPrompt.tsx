import { useEffect, useRef, useState, type ReactNode } from "react";
import { z } from "zod";
import { PairingRequest, pairingRequested, pairingSettled } from "../../../shared/remote.ts";
import { api, ApiRequestError } from "../../app/api.ts";
import { useEvent } from "../../app/events.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Button, Dialog, useToast } from "../../app/ui/index.ts";
import { CodeField } from "./CodeField.tsx";
import { messages } from "./messages.ts";

const Pending = z.array(PairingRequest);

// On every trusted page: a device waits with a code. The person types the code that the device
// shows, so a request from someone else cannot pass for theirs. Closing the prompt denies.
export function PairingPrompt(): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const [requests, setRequests] = useState<readonly PairingRequest[]>([]);
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  // How many news came. A list that is older than the last one would hide a device that waits.
  const news = useRef(0);
  useEffect(() => {
    const load = (): void => {
      const before = news.current;
      api.get("/api/remote/pairing", Pending).then(
        (list) => {
          if (news.current === before) setRequests(list);
          else load();
        },
        () => undefined,
      );
    };
    load();
  }, []);
  useEvent(pairingRequested, (request) => {
    news.current += 1;
    setRequests((current) => [...current.filter((entry) => entry.id !== request.id), request]);
  });
  useEvent(pairingSettled, ({ id }) => {
    news.current += 1;
    setRequests((current) => current.filter((entry) => entry.id !== id));
  });
  // A request that ended leaves the screen by itself.
  const next = requests.reduce<PairingRequest | undefined>(
    (soonest, entry) => (soonest === undefined || entry.expiresAt < soonest.expiresAt ? entry : soonest),
    undefined,
  );
  useEffect(() => {
    if (next === undefined) return;
    const timer = setTimeout(
      () => {
        setRequests((current) => current.filter((entry) => entry.id !== next.id));
      },
      Math.max(0, Date.parse(next.expiresAt) - Date.now()),
    );
    return () => {
      clearTimeout(timer);
    };
  }, [next]);
  useEffect(() => {
    if (requests.length === 0) {
      setCode("");
      setWrong(false);
    }
  }, [requests.length]);
  // The dialog opens on its first button, which refuses the device. The person came to type.
  const field = useRef<HTMLInputElement>(null);
  const asks = requests.length > 0;
  useEffect(() => {
    if (asks) field.current?.focus();
  }, [asks]);
  if (!asks) return null;

  const allow = (event: { preventDefault: () => void }): void => {
    event.preventDefault();
    if (code === "") return;
    setBusy(true);
    api
      .post("/api/remote/pairing/allow", { code }, z.undefined())
      .then(
        () => {
          setCode("");
          toast.show("success", t("promptAllowed"));
        },
        (error: unknown) => {
          if (error instanceof ApiRequestError && error.status === 404) setWrong(true);
          else toast.show("error", t("promptFailed"));
        },
      )
      .finally(() => {
        setBusy(false);
      });
  };
  const denyAll = (): void => {
    const shown = requests;
    setRequests([]);
    for (const entry of shown)
      api
        .post(`/api/remote/pairing/${encodeURIComponent(entry.id)}/deny`, {}, z.undefined())
        .catch(() => undefined);
  };
  return (
    <Dialog
      open
      onClose={denyAll}
      title={t("promptTitle")}
      actions={
        <>
          <Button variant="secondary" disabled={busy} onClick={denyAll}>
            {t("promptDeny")}
          </Button>
          <Button variant="primary" icon="check" busy={busy} type="submit" form="remote-pairing-allow">
            {t("promptAllow")}
          </Button>
        </>
      }
    >
      <form id="remote-pairing-allow" className="stack" onSubmit={allow}>
        <p>{t("promptText")}</p>
        {requests.length > 1 && <p className="page__note">{t("promptMany", { count: requests.length })}</p>}
        <CodeField
          ref={field}
          label={t("promptCode")}
          value={code}
          error={wrong ? t("promptWrong") : undefined}
          onChange={(typed) => {
            setCode(typed);
            setWrong(false);
          }}
        />
      </form>
    </Dialog>
  );
}
