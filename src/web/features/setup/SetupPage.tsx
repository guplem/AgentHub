import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { setupParts, type SetupChange, type SetupPart, type SetupState } from "../../../shared/setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { useRouter } from "../../app/router.tsx";
import { Button, EmptyState, Spinner, StepsHost, useToast, type StepPlace } from "../../app/ui/index.ts";
import { AgentPart } from "./AgentPart.tsx";
import { AiPart } from "./AiPart.tsx";
import { useSetup } from "./data.ts";
import { Ideas } from "./Ideas.tsx";
import { messages } from "./messages.ts";
import { BackupsPart, ComputerPart, PhonePart } from "./OtherParts.tsx";
import type { PartProps } from "./parts.tsx";
import { Ready } from "./Ready.tsx";
import { SetupMap } from "./SetupMap.tsx";

const panels: Readonly<Record<SetupPart, ComponentType<PartProps>>> = {
  ai: AiPart,
  agent: AgentPart,
  phone: PhonePart,
  backups: BackupsPart,
  computer: ComputerPart,
};

// The first-run setup: one part at a time, with the map of all parts and some ideas for agents.
export function SetupPage(): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const { navigate } = useRouter();
  const { state, failed, reload, act: save } = useSetup();
  // Each page keeps its own place. A step on the phone must not close the form that the person fills
  // in on the computer; the marks of the map are shared.
  const [place, setPlace] = useState<SetupState["part"] | undefined>(undefined);
  const act = useCallback(
    (change: SetupChange): void => {
      void save(change).then((saved) => {
        if (saved === null) toast.show("error", t("saveFailed"));
        else if (change.do === "open" || change.do === "settle") setPlace(saved.part);
      });
    },
    [save, toast, t],
  );
  // The steps inside a part tell their place here, so the page shows one progress.
  const [step, setStep] = useState<StepPlace | null>(null);
  // A new part replaces the button that was pressed, so the focus and the eye go to its title.
  const heading = useRef<HTMLHeadingElement>(null);
  const part = place ?? state?.part;
  useEffect(() => {
    setPlace((before) => before ?? part);
  }, [part]);
  const shown = useRef(part);
  useEffect(() => {
    if (shown.current !== undefined && shown.current !== part) {
      heading.current?.focus({ preventScroll: true });
      scrollTo({ top: 0 });
    }
    shown.current = part;
  }, [part]);
  if (state === undefined || part === undefined)
    return failed ? (
      <EmptyState
        icon="wifi-off"
        title={t("loadFailed")}
        actions={
          <Button variant="primary" onClick={reload}>
            {t("retry")}
          </Button>
        }
      />
    ) : (
      <Spinner />
    );
  if (part === "ready") return <Ready state={state} act={act} />;
  const current = part;
  const Panel = panels[current];
  const number = setupParts.indexOf(current) + 1;
  return (
    <div className="setup">
      <SetupMap
        state={state}
        current={current}
        onOpen={(open) => {
          act({ do: "open", part: open });
        }}
      />
      <section className="setup__main">
        <header>
          <p className="setup__count" data-step={step?.current}>
            {step === null
              ? t("count", { number, total: setupParts.length })
              : t("countStep", {
                  number,
                  total: setupParts.length,
                  step: step.current,
                  steps: step.total,
                })}
          </p>
          <h1 ref={heading} tabIndex={-1} className="page__title">
            {t(`${current}Title`)}
          </h1>
        </header>
        <StepsHost value={setStep}>
          <Panel
            key={current}
            state={state}
            act={act}
            settle={(as) => {
              act({ do: "settle", part: current, as });
            }}
          />
        </StepsHost>
        <Button
          size="sm"
          className="setup__leave"
          onClick={() => {
            navigate("/");
          }}
        >
          {t("leave")}
        </Button>
      </section>
      <Ideas part={current} />
    </div>
  );
}
