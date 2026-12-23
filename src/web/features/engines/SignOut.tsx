import { useState, type ReactNode } from "react";
import type { EngineInfo } from "../../../shared/engine-setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Dialog, useToast } from "../../app/ui/index.ts";
import { SharedNote } from "../profiles/index.tsx";
import { engineActions } from "./data.ts";
import { engineKeys } from "./flow.ts";
import { messages } from "./messages.ts";

// The quiet way out of an AI's account, such as to use another one. It asks first, because the agents
// stop answering after it.
export function SignOut({
  engine,
  onDone,
}: {
  readonly engine: EngineInfo;
  readonly onDone: () => void;
}): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const [working, setWorking] = useState(false);
  const [asking, setAsking] = useState(false);
  const name = t(engineKeys[engine.name].name);
  const close = (): void => {
    setAsking(false);
  };
  // The question closes at once: a sign-out that runs cannot be cancelled.
  const signOut = async (): Promise<void> => {
    close();
    setWorking(true);
    try {
      const { status } = await engineActions.logout(engine.name);
      // A login that comes from elsewhere, such as a key in the settings of the computer, stays.
      if (status.loggedIn) toast.show("error", t("signOutStays", { name }));
      else {
        toast.show("success", t("signedOut", { name }));
        onDone();
      }
    } catch {
      toast.show("error", t("actionFailed"));
    }
    setWorking(false);
  };
  return (
    <>
      <Button
        variant="ghost"
        busy={working}
        onClick={() => {
          setAsking(true);
        }}
      >
        {t("signOut")}
      </Button>
      <Dialog
        open={asking}
        onClose={close}
        title={t("signOutTitle", { name })}
        actions={
          <>
            <Button variant="secondary" onClick={close}>
              {t("cancel")}
            </Button>
            <Button variant="danger" onClick={signOut}>
              {t("signOut")}
            </Button>
          </>
        }
      >
        <div className="stack">
          <p>{t("signOutText", { name })}</p>
          <p>{t("signOutOthers")}</p>
          <SharedNote />
        </div>
      </Dialog>
    </>
  );
}
