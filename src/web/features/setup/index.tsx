import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useConnected } from "../../app/events.tsx";
import type { WebFeature } from "../../app/feature.ts";
import { useT } from "../../app/i18n/index.ts";
import { Link, useRouter } from "../../app/router.tsx";
import { Button, Dialog, Icon, Row, useToast } from "../../app/ui/index.ts";
import { readSetup, useSetup } from "./data.ts";
import { messages } from "./messages.ts";
import "./setup.css";
import "./unfinished.css";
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

// At the top of the settings while the setup is not finished: the way back to it.
export function SetupUnfinished(): ReactNode {
  const t = useT(messages);
  const { state } = useSetup();
  if (state === undefined || state.finished) return null;
  return (
    <Link to={path} className="setup-unfinished press">
      <span className="setup-unfinished__icon">
        <Icon name="sparkles" size={22} />
      </span>
      <span className="setup-unfinished__text">
        <span className="setup-unfinished__title">{t("cardOn")}</span>
        <span>{t("cardOnText")}</span>
      </span>
      <Icon name="chevron-right" size={20} />
    </Link>
  );
}

// The line of the settings that runs a finished setup again, after a question.
export function SetupRow(): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const { navigate } = useRouter();
  const { state, act } = useSetup();
  const [asking, setAsking] = useState(false);
  if (state?.finished !== true) return null;
  const open = async (): Promise<void> => {
    if ((await act({ do: "again" })) === null) {
      toast.show("error", t("saveFailed"));
      return;
    }
    navigate(path);
  };
  return (
    <>
      <Row
        area="setup"
        icon="refresh"
        title={t("cardAgain")}
        about={t("cardAgainAbout")}
        onClick={() => {
          setAsking(true);
        }}
      />
      {createPortal(
        <Dialog
          open={asking}
          onClose={() => {
            setAsking(false);
          }}
          title={t("againTitle")}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  setAsking(false);
                }}
              >
                {t("againNo")}
              </Button>
              <Button variant="primary" onClick={open}>
                {t("againYes")}
              </Button>
            </>
          }
        >
          <p>{t("againText")}</p>
        </Dialog>,
        document.body,
      )}
    </>
  );
}

export const feature: WebFeature = {
  id: "setup",
  path,
  Page: SetupPage,
  Overlay: SetupStarter,
  focus: true,
};
