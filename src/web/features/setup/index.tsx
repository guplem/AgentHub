import { useEffect, useRef, type ReactNode } from "react";
import { useConnected } from "../../app/events.tsx";
import type { WebFeature } from "../../app/feature.ts";
import { useT } from "../../app/i18n/index.ts";
import { useRouter } from "../../app/router.tsx";
import { Button, Card, useToast } from "../../app/ui/index.ts";
import { readSetup, useSetup } from "./data.ts";
import { messages } from "./messages.ts";
import "./setup.css";
import { SetupPage } from "./SetupPage.tsx";

const path = "/setup";
const askAgainMs = 1_000;

// Opens the setup by itself on a visit that starts at the first page, until it is finished. A person
// who leaves it stays out for the rest of the visit.
function SetupStarter(): ReactNode {
  const { navigate } = useRouter();
  // An app that opens before the computer answers asks again once it is reached.
  const connected = useConnected();
  const waiting = useRef(location.pathname === "/");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current = true;
    // The connection may be back before the first question fails, so a failure also asks again.
    const ask = (): void => {
      if (!waiting.current) return;
      readSetup().then(
        (state) => {
          if (!waiting.current) return;
          waiting.current = false;
          if (!state.finished && location.pathname === "/") navigate(path, { replace: true });
        },
        () => {
          if (current) timer = setTimeout(ask, askAgainMs);
        },
      );
    };
    ask();
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [navigate, connected]);
  return null;
}

// One card for the settings page: go on with the setup, or run it again.
export function SetupCard(): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const { navigate } = useRouter();
  const { state, act } = useSetup();
  if (state === undefined) return null;
  const again = state.finished;
  const open = async (): Promise<void> => {
    if (again && (await act({ do: "again" })) === null) {
      toast.show("error", t("saveFailed"));
      return;
    }
    navigate(path);
  };
  return (
    <Card>
      <div className="stack">
        <h2 className="page__heading">{t("cardTitle")}</h2>
        <p className="page__note">{t(again ? "cardAgainText" : "cardOnText")}</p>
        <Button variant={again ? "secondary" : "primary"} className="setup-start" onClick={() => void open()}>
          {t(again ? "cardAgain" : "cardOn")}
        </Button>
      </div>
    </Card>
  );
}

export const feature: WebFeature = {
  id: "setup",
  path,
  Page: SetupPage,
  Overlay: SetupStarter,
  focus: true,
};
