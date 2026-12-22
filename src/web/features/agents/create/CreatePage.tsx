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
import { Button, Card, Icon, Steps, TextField, useToast } from "../../../app/ui/index.ts";
import { agentPath } from "../paths.ts";
import { ColorPicker, IconPicker } from "../pickers.tsx";
import { FolderNotes } from "./FolderNotes.tsx";
import { errorKey, ideas, newFolderPreview, type Idea } from "./logic.ts";
import "./create.css";
import { messages } from "./messages.ts";
import { SuggestedAgent } from "./Suggestion.tsx";

function Ideas({ onPick }: { readonly onPick: (idea: Idea) => void }): ReactNode {
  const t = useT(messages);
  return (
    <aside className="agents-create__ideas" aria-labelledby="agents-ideas">
      <h3 id="agents-ideas" className="agents-create__ideas-title">
        <Icon name="sparkles" size={18} />
        {t("ideas")}
      </h3>
      <p className="page__note">{t("ideasText")}</p>
      <ul className="agents-create__idea-list">
        {ideas.map((idea) => (
          <li key={idea.key}>
            <button
              type="button"
              className="agents-create__idea"
              onClick={() => {
                onPick(idea);
              }}
            >
              <Icon name={idea.icon} size={18} />
              <span>{t(`idea${idea.key}Name`)}</span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

// "Create an agent" in three short steps: what it is for, how it looks, where it lives. A later
// feature may then open a chat that finishes the agent (`agent.afterCreate`).
export function CreateAgent({
  onCreated,
  start = null,
  suggest = true,
}: {
  // Offers a ready-made agent first. False where the person just chose to make their own.
  readonly suggest?: boolean;
  // The ready-made agent that the person picked before, such as in the setup.
  readonly start?: AgentTemplateView | null;
  // The agent exists. `purpose` is what the person wrote.
  readonly onCreated: (agent: Agent, purpose: string) => void;
}): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const { language } = usePreferences();
  const [step, setStep] = useState(1);
  const [template, setTemplate] = useState(start);
  const [name, setName] = useState(start?.card[language].name ?? "");
  const [purpose, setPurpose] = useState("");
  const [color, setColor] = useState<AgentColor>(start?.color ?? "blue");
  const [icon, setIcon] = useState<AgentIcon>(start?.icon ?? "bot");
  const [parent, setParent] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstStep = useRef(true);

  // A new step replaces the fields, so the focus moves to its heading instead of getting lost.
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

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

  const pick = (idea: Idea): void => {
    setName(t(`idea${idea.key}Name`));
    setPurpose(t(`idea${idea.key}`));
    setColor(idea.color);
    setIcon(idea.icon);
  };
  // With a ready-made agent the person only names it. Null goes back to an empty form.
  const startFrom = (picked: AgentTemplateView | null): void => {
    setTemplate(picked);
    setName(picked?.card[language].name ?? "");
    setPurpose("");
    setColor(picked?.color ?? "blue");
    setIcon(picked?.icon ?? "bot");
    setError(null);
  };
  const next = (event: SyntheticEvent): void => {
    event.preventDefault();
    // The second click of a double click lands on the button of the next step: ignore it.
    if ((event as MouseEvent).detail > 1 || step >= 3) return;
    if (step === 1 && name.trim() === "") {
      setError(t("nameNeeded"));
      return;
    }
    setError(null);
    setStep((value) => value + 1);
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
      onCreated(agent, purpose);
    } catch (failure) {
      setBusy(false);
      setError(t(errorKey(failure)));
    }
  };

  return (
    <div className="stack agents-create">
      <Steps current={step} total={3} />
      {step === 1 && template === null && suggest && <SuggestedAgent onPick={startFrom} />}
      <div className="agents-create__body">
        <Card>
          <form className="stack" onSubmit={next}>
            {step === 1 && (
              <>
                <h2 ref={heading} tabIndex={-1} className="page__heading">
                  {t(template === null ? "nameStep" : "templateStep")}
                </h2>
                <TextField
                  label={t("name")}
                  hint={t(template === null ? "nameHint" : "templateNameHint")}
                  value={name}
                  maxLength={80}
                  autoFocus
                  onChange={(event) => {
                    setName(event.target.value);
                  }}
                  {...(error === null ? {} : { error })}
                />
                {template === null ? (
                  <TextField
                    multiline
                    label={t("purpose")}
                    hint={t("purposeHint")}
                    value={purpose}
                    maxLength={2000}
                    onChange={(event) => {
                      setPurpose(event.target.value);
                    }}
                  />
                ) : (
                  <>
                    <p>{template.card[language].text}</p>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="agents-create__other"
                      onClick={() => {
                        startFrom(null);
                      }}
                    >
                      {t("templateOther")}
                    </Button>
                  </>
                )}
              </>
            )}
            {step === 2 && (
              <>
                <h2 ref={heading} tabIndex={-1} className="page__heading">
                  {t("lookStep")}
                </h2>
                <ColorPicker label={t("color")} value={color} onChange={setColor} />
                <IconPicker label={t("icon")} color={color} value={icon} onChange={setIcon} />
              </>
            )}
            {step === 3 && (
              <>
                <h2 ref={heading} tabIndex={-1} className="page__heading">
                  {t("placeStep")}
                </h2>
                <p>{t("placeText")}</p>
                <div className="agents-create__place">
                  <Icon name="folder" />
                  <div className="agents-create__path">
                    {parent === null ? "…" : <FolderWay path={newFolderPreview(parent, name)} />}
                  </div>
                </div>
                {parent !== null && <FolderNotes folder={newFolderPreview(parent, name)} />}
                <Button
                  variant="secondary"
                  icon="folder-open"
                  onClick={() => {
                    setPicking(true);
                  }}
                >
                  {t("change")}
                </Button>
                {error !== null && (
                  <p className="agents-create__error" role="alert">
                    {error}
                  </p>
                )}
              </>
            )}
            <div className="agents-create__actions">
              {step > 1 && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setError(null);
                    setStep((value) => value - 1);
                  }}
                >
                  {t("back")}
                </Button>
              )}
              {step < 3 ? (
                <Button key="next" variant="primary" onClick={next}>
                  {t("next")}
                </Button>
              ) : (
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
              )}
            </div>
          </form>
        </Card>
        {step === 1 && template === null && <Ideas onPick={pick} />}
      </div>
      <FolderPickerDialog
        open={picking}
        start={parent}
        title={t("pickTitle")}
        onClose={() => {
          setPicking(false);
        }}
        onPick={(path) => {
          setParent(path);
          setPicking(false);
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
  const open = (agent: Agent, purpose: string): void => {
    const after = features
      .map((feature) => feature.agent?.afterCreate?.(agent, purpose) ?? null)
      .find(Boolean);
    navigate(after ?? agentPath(agent.id));
  };
  return (
    <section className="page">
      <Link to="/" className="agent-page__back">
        <Icon name="chevron-left" size={18} />
        {t("back")}
      </Link>
      <h1 className="page__title">{t("createTitle")}</h1>
      <CreateAgent onCreated={open} />
      <HelpLink topic="good" />
    </section>
  );
}
