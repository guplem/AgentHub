import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type SyntheticEvent } from "react";
import type { AgentColor } from "../../../../shared/agent-colors.ts";
import {
  Agent,
  AgentDefaults,
  type AgentIcon,
  type AgentTemplateView,
  type CreateAgentBody,
} from "../../../../shared/agents.ts";
import { useFeatures } from "../../../app/agents-context.tsx";
import { api } from "../../../app/api.ts";
import { FolderPickerDialog } from "../../../app/folders/FolderPickerDialog.tsx";
import { HelpLink } from "../../../app/help.tsx";
import { FolderWay } from "../../../app/folders/FolderWay.tsx";
import { useT } from "../../../app/i18n/index.ts";
import { usePreferences } from "../../../app/preferences.tsx";
import { Link, useRouter } from "../../../app/router.tsx";
import {
  AgentAvatar,
  Button,
  Disclosure,
  Icon,
  StepCard,
  Steps,
  StepTitle,
  TextField,
  useToast,
} from "../../../app/ui/index.ts";
import { useStepHistory } from "../../../app/use-step-history.ts";
import { agentPath } from "../paths.ts";
import { ColorPicker, IconPicker } from "../pickers.tsx";
import { FolderNotes } from "./FolderNotes.tsx";
import {
  createNumber,
  createTotal,
  errorKey,
  ideas,
  newFolderPreview,
  type CreateStep,
  type Idea,
} from "./logic.ts";
import "./create.css";
import { messages } from "./messages.ts";
import { SuggestedAgent } from "./Suggestion.tsx";

// What an agent can be for, as choices to tap.
function Ideas({
  onPick,
  onOwn,
}: {
  readonly onPick: (idea: Idea) => void;
  readonly onOwn: () => void;
}): ReactNode {
  const t = useT(messages);
  return (
    <ul className="agents-create__idea-list" aria-label={t("ideas")}>
      {ideas.map((idea) => (
        <li key={idea.key}>
          <button
            type="button"
            className="agents-create__idea"
            onClick={() => {
              onPick(idea);
            }}
          >
            <AgentAvatar color={idea.color} icon={idea.icon} />
            <span>{t(`idea${idea.key}Name`)}</span>
          </button>
        </li>
      ))}
      <li>
        <button type="button" className="agents-create__idea agents-create__idea--own" onClick={onOwn}>
          <span className="agents-create__pencil">
            <Icon name="pencil" />
          </span>
          <span>{t("own")}</span>
        </button>
      </li>
    </ul>
  );
}

// "Create an agent" in three short steps: what it is for, its name, where it lives. A later
// feature may then open a chat that finishes the agent (`agent.afterCreate`).
export function CreateAgent({
  onCreated,
  onStep,
  otherWays,
}: {
  // Tells the page whether the person is at the first step, where its own way back makes sense.
  readonly onStep?: (first: boolean) => void;
  // More ways to get an agent, below the ideas, such as in the setup.
  readonly otherWays?: ReactNode;
  // The agent exists. `purpose` is what the person wrote.
  readonly onCreated: (agent: Agent, purpose: string) => void;
}): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const { language } = usePreferences();
  const { step: at, go, back, finish } = useStepHistory<CreateStep | "picking">("ideas");
  // The folder picker is a place of its own, so the Back of a phone closes it and nothing else.
  const picking = at === "picking";
  const step = picking ? "place" : at;
  const [wroteOwn, setWroteOwn] = useState(false);
  const [template, setTemplate] = useState<AgentTemplateView | null>(null);
  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [color, setColor] = useState<AgentColor>("blue");
  const [icon, setIcon] = useState<AgentIcon>("bot");
  const [parent, setParent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstStep = useRef(true);

  // A new step replaces the fields, so the focus moves to its field, or to its heading when it has none.
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    if (step === "ideas" || step === "place") heading.current?.focus();
  }, [step]);
  useEffect(() => {
    // A step back by the browser leaves an old problem behind too.
    setError(null);
    onStep?.(step === "ideas");
  }, [step, onStep]);

  useEffect(() => {
    let current = true;
    void api.get("/api/agents/defaults", AgentDefaults).then(
      (defaults) => {
        if (current) setParent((before) => before ?? defaults.parent);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, []);

  const begin = (from: {
    readonly name: string;
    readonly purpose: string;
    readonly color: AgentColor;
    readonly icon: AgentIcon;
    readonly template: AgentTemplateView | null;
  }): void => {
    setName(from.name);
    setPurpose(from.purpose);
    setColor(from.color);
    setIcon(from.icon);
    setTemplate(from.template);
    setWroteOwn(false);
    go("name");
  };
  const writeOwn = (): void => {
    // What they wrote before stays. An idea that they left behind does not.
    if (!wroteOwn) {
      setName("");
      setPurpose("");
      setColor("blue");
      setIcon("bot");
      setTemplate(null);
    }
    setWroteOwn(true);
    go("own");
  };
  const next = (event: SyntheticEvent): void => {
    event.preventDefault();
    // The second click of a double click lands on the button of the next step: ignore it.
    if ((event as MouseEvent).detail > 1) return;
    if (step === "name" && name.trim() === "") {
      setError(t("nameNeeded"));
      return;
    }
    if (step === "own") go("name");
    if (step === "name") go("place");
  };
  const create = async (): Promise<void> => {
    if (parent === null) return;
    setBusy(true);
    setError(null);
    const body: CreateAgentBody = {
      name,
      purpose,
      color,
      icon,
      parent,
      language,
      ...(template === null ? {} : { template: template.id }),
    };
    try {
      const agent = await api.post("/api/agents/create", body, Agent);
      toast.show("success", t("created", { name: agent.name }));
      finish(() => {
        onCreated(agent, purpose);
      });
    } catch (failure) {
      setBusy(false);
      setError(t(errorKey(failure)));
    }
  };
  const steps = <Steps current={createNumber[step]} total={createTotal} />;

  if (step === "ideas")
    return (
      <div className="stack">
        {steps}
        <StepTitle ref={heading} tabIndex={-1}>
          {t("ideasStep")}
        </StepTitle>
        <SuggestedAgent
          onPick={(picked) => {
            begin({
              name: picked.card[language].name,
              purpose: "",
              color: picked.color,
              icon: picked.icon,
              template: picked,
            });
          }}
        />
        <Ideas
          onOwn={writeOwn}
          onPick={(idea) => {
            begin({
              name: t(`idea${idea.key}Name`),
              purpose: t(`idea${idea.key}`),
              color: idea.color,
              icon: idea.icon,
              template: null,
            });
          }}
        />
        {otherWays}
      </div>
    );
  const purposeField = (label: string): ReactNode => (
    <TextField
      multiline
      label={label}
      hint={t("purposeHint")}
      value={purpose}
      maxLength={2000}
      autoFocus={step === "own"}
      onChange={(event) => {
        setPurpose(event.target.value);
      }}
    />
  );
  return (
    <div className="stack">
      {steps}
      <StepCard>
        <form className="stack" onSubmit={next}>
          {step === "own" && (
            <>
              <StepTitle ref={heading} tabIndex={-1}>
                {t("ideasStep")}
              </StepTitle>
              {purposeField(t("purpose"))}
            </>
          )}
          {step === "name" && (
            <>
              <StepTitle ref={heading} tabIndex={-1}>
                {t("nameStep")}
              </StepTitle>
              <div className="agents-create__name">
                <AgentAvatar color={color} icon={icon} size={64} />
                <TextField
                  label={t("name")}
                  hint={t(template === null ? "nameHint" : "templateNameHint")}
                  value={name}
                  maxLength={80}
                  autoFocus
                  onChange={(event) => {
                    setName(event.target.value);
                    if (event.target.value.trim() !== "") setError(null);
                  }}
                  {...(error === null ? {} : { error })}
                />
              </div>
              <div>
                <Disclosure label={t("lookStep")}>
                  <ColorPicker label={t("color")} value={color} onChange={setColor} />
                  <IconPicker label={t("icon")} color={color} value={icon} onChange={setIcon} />
                </Disclosure>
                {template === null && !wroteOwn && (
                  <Disclosure label={t("purposeStep")}>{purposeField(t("purpose"))}</Disclosure>
                )}
              </div>
            </>
          )}
          {step === "place" && (
            <>
              <StepTitle ref={heading} tabIndex={-1}>
                {t("placeStep")}
              </StepTitle>
              <p>{t("placeText")}</p>
              <div className="agents-create__place">
                <Icon name="folder" />
                <div className="agents-create__path">
                  {parent === null ? "…" : <FolderWay path={newFolderPreview(parent, name)} />}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    go("picking");
                  }}
                >
                  {t("change")}
                </Button>
              </div>
              {parent !== null && <FolderNotes folder={newFolderPreview(parent, name)} />}
              {error !== null && (
                <p className="agents-create__error" role="alert">
                  {error}
                </p>
              )}
            </>
          )}
          <div className="agents-create__actions">
            {step === "place" ? (
              <Button
                key="create"
                variant="primary"
                busy={busy}
                disabled={parent === null}
                onClick={(event) => {
                  if (event.detail > 1 || busy) return;
                  void create();
                }}
              >
                {t("createButton")}
              </Button>
            ) : (
              <Button key="next" variant="primary" onClick={next}>
                {t("next")}
              </Button>
            )}
            <Button variant="ghost" icon="chevron-left" onClick={back}>
              {t("back")}
            </Button>
          </div>
        </form>
      </StepCard>
      <FolderPickerDialog
        open={picking}
        start={parent}
        title={t("pickTitle")}
        onClose={back}
        onPick={(path) => {
          setParent(path);
          back();
        }}
      />
    </div>
  );
}

// The page of "Create an agent". A feature may name the next address, such as the first chat.
export function CreatePage(): ReactNode {
  const t = useT(messages);
  const features = useFeatures();
  const { navigate } = useRouter();
  // After the first step the form has its own way back, and the page shows only that one.
  const [first, setFirst] = useState(true);
  const open = (agent: Agent, purpose: string): void => {
    const after = features
      .map((feature) => feature.agent?.afterCreate?.(agent, purpose) ?? null)
      .find(Boolean);
    // The form is done, so the browser's Back does not open an empty one.
    navigate(after ?? agentPath(agent.id), { replace: true });
  };
  return (
    <section className="page">
      {first && (
        <Link to="/" className="agent-page__back">
          <Icon name="chevron-left" size={18} />
          {t("backToAgents")}
        </Link>
      )}
      <h1 className="page__title">{t("createTitle")}</h1>
      <CreateAgent onCreated={open} onStep={setFirst} />
      <HelpLink topic="good" />
    </section>
  );
}
