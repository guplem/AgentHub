import { useState, type ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import { useT } from "../../app/i18n/index.ts";
import { Disclosure, Spinner } from "../../app/ui/index.ts";
import {
  EngineLogo,
  EnginePicker,
  engineProducts,
  EngineSetup,
  isReady,
  useEngines,
} from "../engines/index.tsx";
import { aiQuestion, isInstalled } from "./ai-question.ts";
import { messages } from "./messages.ts";
import { Ask, GoOn, LoadFailed, Quiet, type PartProps } from "./parts.tsx";

const titles = { which: "aiWhich", other: "aiAny", known: "aiKnown" } as const;

// Part 1: the AI. The first question depends on what is on the computer (`ai-question.ts`). Then the
// steps of that AI: install, sign in, and a check that runs by itself.
export function AiPart({ state, act, settle }: PartProps): ReactNode {
  const t = useT(messages);
  const engines = useEngines();
  // The person wants another AI than the ones that are ready.
  const [other, setOther] = useState(false);
  const { list, defaultEngine } = engines;
  if (list === null) return engines.failed ? <LoadFailed onRetry={engines.reload} /> : <Spinner />;
  const pick = (engine: EngineName | null): void => {
    act({ do: "engine", engine });
  };
  const picked = list.find((info) => info.name === state.engine);
  if (picked !== undefined)
    return (
      <EngineSetup
        engine={picked}
        defaultEngine={defaultEngine}
        onReady={() => {
          settle("done");
        }}
        other={{
          label: t("aiOther"),
          onPress: () => {
            // Else the only AI that is ready would come right back.
            setOther(true);
            pick(null);
          },
        }}
      />
    );
  const question = aiQuestion(list, isReady, other);
  if (question.ask === "use") {
    const name = engineProducts[question.engine.name];
    return (
      <div className="stack">
        <EngineLogo engine={question.engine.name} size={72} />
        <Ask title={t("aiHave", { name })}>
          <p>{t("aiHaveText")}</p>
          <div className="setup-actions">
            <GoOn
              label={t("aiUse", { name })}
              onPress={() => {
                pick(question.engine.name);
              }}
            />
            <Quiet
              onPress={() => {
                setOther(true);
              }}
            >
              {t("aiOther")}
            </Quiet>
          </div>
        </Ask>
      </div>
    );
  }
  return (
    <Ask title={t(titles[question.ask])}>
      <p>{t("aiText")}</p>
      <EnginePicker
        engines={question.first}
        defaultEngine={defaultEngine}
        states="news"
        {...(question.ask === "known" && !isInstalled(list, "antigravity")
          ? { names: { antigravity: { name: t("aiNone"), text: t("aiNoneText") } } }
          : {})}
        onPick={pick}
      />
      {question.more.length > 0 && (
        <Disclosure label={t("aiMore")}>
          <EnginePicker engines={question.more} defaultEngine={defaultEngine} states="news" onPick={pick} />
        </Disclosure>
      )}
      {question.ask === "which" && (
        <Quiet
          onPress={() => {
            setOther(true);
          }}
        >
          {t("aiOther")}
        </Quiet>
      )}
      {question.ask === "other" && (
        <Quiet
          back
          onPress={() => {
            setOther(false);
          }}
        >
          {t("back")}
        </Quiet>
      )}
    </Ask>
  );
}
