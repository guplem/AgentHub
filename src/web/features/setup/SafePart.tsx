import { useEffect, useState, type ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { Loading } from "../../app/ui/index.ts";
import { BackupsPlaces, hasPicked, SafePlace, useBackups, useGitHubSetup } from "../backups/index.tsx";
import { messages } from "./messages.ts";
import { Ask, GoOn, GoOnAnyway, LoadFailed, NotNow, Quiet, type PartProps } from "./parts.tsx";
import { safeStep } from "./safe-step.ts";

const titles = { problem: "safeBroken", news: "safeNews", home: "safeHome" } as const;

// Part 2: a safe place, before the first agent, because it decides where new agents live. GitHub is a
// question of its own after the folder, also for a person who left the folder for later.
export function SafePart({ settle, act }: PartProps): ReactNode {
  const t = useT(messages);
  const { view, failed, reload, set } = useBackups();
  const [asking, setAsking] = useState<boolean | null>(null);
  const [seen, setSeen] = useState(false);
  // The person answered, also with a folder that is no backup place.
  const [chosen, setChosen] = useState(false);
  const picked = view !== undefined && hasPicked(view);
  const end = (): unknown => settle(picked || chosen ? "done" : "skipped");
  const askFolder = (): void => {
    setSeen(false);
    setAsking(true);
  };
  const {
    screen: github,
    joining,
    login,
  } = useGitHubSetup(
    view,
    <>
      <NotNow onPress={end} />
      <Quiet back onPress={askFolder}>
        {t("back")}
      </Quiet>
    </>,
  );
  useEffect(() => {
    if (view !== undefined) setAsking((before) => before ?? !hasPicked(view));
  }, [view]);
  if (view === undefined) return failed ? <LoadFailed onRetry={reload} /> : <Loading what="backups" />;
  if (asking === null) return <Loading what="backups" />;
  const step = safeStep({
    asking,
    seen,
    github: github !== null,
    joining,
    picked,
    broken: view.state === "problem",
  });
  if (step === "github") return github;
  const goOn = (): unknown => {
    if (github === null) return end();
    setSeen(true);
    return null;
  };
  if (step === "place") {
    const close = (): void => {
      setAsking(false);
    };
    return (
      <SafePlace
        about="backups"
        hasAgents={view.agents.length > 0}
        onAgent={(id, how) => {
          act({ do: "agent", agent: { id, how, purpose: "" } });
        }}
        onSaved={(saved) => {
          // At once: the news of the server comes a moment later, and nothing may look unsafe meanwhile.
          if (saved === null) reload();
          else set(saved);
          setChosen(true);
        }}
        onDone={close}
        later={
          picked || chosen ? (
            <Quiet back onPress={close}>
              {t("back")}
            </Quiet>
          ) : (
            <NotNow
              onPress={() => {
                close();
                return goOn();
              }}
            />
          )
        }
      />
    );
  }
  return (
    <Ask good={step === "news"} title={t(titles[step])}>
      {step === "news" && <p>{t("safeNewsText")}</p>}
      {step === "home" && <p>{t("safeHomeText")}</p>}
      {/* A backup that does not work shows its place, which says what to do. */}
      {step === "problem" && <BackupsPlaces login={login} />}
      <div className="setup-actions">
        {step === "problem" ? <GoOnAnyway onPress={goOn} /> : <GoOn onPress={goOn} />}
        <Quiet onPress={askFolder}>{t(picked ? "safeMore" : "safeFirst")}</Quiet>
      </div>
    </Ask>
  );
}
