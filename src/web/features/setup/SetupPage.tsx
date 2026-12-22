import { useCallback, useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import { setupParts, type SetupChange, type SetupPart, type SetupState } from "../../../shared/setup.ts";
import { HelpLink, type HelpTopic } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { useNoAnswer } from "../../app/no-answer.ts";
import { useRouter } from "../../app/router.tsx";
import { Button, EmptyState, Spinner, StepsHost, useToast, type StepPlace } from "../../app/ui/index.ts";
import { AgentPart } from "./AgentPart.tsx";
import { AiPart } from "./AiPart.tsx";
import { ComputerPart } from "./ComputerPart.tsx";
import { useSetup } from "./data.ts";
import { SceneTurns } from "./LiveScene.tsx";
import { messages } from "./messages.ts";
import type { PartProps } from "./parts.tsx";
import { PhonePart } from "./PhonePart.tsx";
import { Ready } from "./Ready.tsx";
import { SafePart } from "./SafePart.tsx";
import { SetupMap } from "./SetupMap.tsx";
import { Welcome } from "./Welcome.tsx";

const panels: Readonly<Record<SetupPart, ComponentType<PartProps>>> = {
  ai: AiPart,
  backups: SafePart,
  agent: AgentPart,
  phone: PhonePart,
  computer: ComputerPart,
};

// The help pages of each part, at the foot of the page.
const help: Readonly<Record<SetupPart, readonly HelpTopic[]>> = {
  ai: ["ai", "privacy"],
  backups: ["backups", "privacy"],
  agent: ["agent"],
  phone: ["phone"],
  computer: [],
};

// The first-run setup: the first words, then one step at a time in the middle of the page. The map of the
// parts, the help and the way out stay at the edges.
export function SetupPage(): ReactNode {
  const t = useT(messages);
  const noAnswer = useNoAnswer();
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
  // The title of a step takes the focus and the eye when the pressed button is gone (`StepTitle`).
  const [below, setBelow] = useState<HTMLElement | null>(null);
  const host = useMemo(() => ({ tell: setStep, meanwhile: { show: <SceneTurns />, place: below } }), [below]);
  const part = place ?? state?.part;
  useEffect(() => {
    setPlace((before) => before ?? part);
  }, [part]);
  if (state === undefined || part === undefined)
    return failed ? (
      <EmptyState
        icon="wifi-off"
        title={t("loadFailedTitle")}
        text={noAnswer}
        actions={
          <Button variant="primary" onClick={reload}>
            {t("retry")}
          </Button>
        }
      />
    ) : (
      <Spinner />
    );
  const leave = (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => {
        navigate("/");
      }}
    >
      {t("leave")}
    </Button>
  );
  if (!state.welcomed)
    return (
      <div className="setup-first">
        <Welcome
          onBegin={() => {
            act({ do: "begin" });
          }}
        />
        <footer className="setup-foot">{leave}</footer>
      </div>
    );
  if (part === "ready") return <Ready state={state} act={act} />;
  const Panel = panels[part];
  const index = setupParts.indexOf(part);
  const before = setupParts[index - 1];
  const open = (to: SetupPart): void => {
    act({ do: "open", part: to });
  };
  const count = { number: index + 1, total: setupParts.length };
  return (
    <div className="setup">
      <SetupMap state={state} current={part} onOpen={open} />
      <div className="setup__main">
        <div className="setup__count">
          {before !== undefined && (
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              icon="chevron-left"
              label={t("backTo", { name: t(before) })}
              onClick={() => {
                open(before);
              }}
            />
          )}
          <p data-step={step?.current}>
            {step === null
              ? t("count", count)
              : t("countStep", { ...count, step: step.current, steps: step.total })}
          </p>
        </div>
        <section className="setup__step">
          <StepsHost value={host}>
            <Panel
              key={part}
              state={state}
              act={act}
              settle={(as) => {
                act({ do: "settle", part, as });
              }}
            />
          </StepsHost>
          <div ref={setBelow} />
        </section>
        <footer className="setup-foot">
          {help[part].map((topic) => (
            <HelpLink key={topic} topic={topic} />
          ))}
          {leave}
        </footer>
      </div>
    </div>
  );
}
