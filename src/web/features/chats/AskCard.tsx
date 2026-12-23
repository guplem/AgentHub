import { useEffect, useId, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import type { Agent } from "../../../shared/agents.ts";
import type { AskAnswerBody, ChatAnswer, ChatQuestion } from "../../../shared/chats.ts";
import type { ActionKind } from "../../../shared/engine-events.ts";
import { ApiRequestError } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Icon, TextField, useToast } from "../../app/ui/index.ts";
import { chatActions } from "./data.ts";
import { messages } from "./messages.ts";
import { stepMessages } from "./steps-messages.ts";
import { askLine } from "./steps.ts";
import type { Ask } from "./view.ts";

type Key = keyof (typeof messages)["en"];

const askTitles: Readonly<Record<ActionKind, Key>> = {
  "read-outside": "askRead",
  "write-outside": "askWrite",
  "run-command": "askCommand",
  network: "askNetwork",
  other: "askOther",
};

// Sends the person's answer. When another device answered first, the card changes by itself.
interface Answering {
  readonly busy: boolean;
  readonly send: (body: AskAnswerBody) => Promise<void>;
}

function useAnswer(chatId: string, askId: string): Answering {
  const t = useT(messages);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const send = (body: AskAnswerBody): Promise<void> => {
    if (busy) return Promise.resolve();
    setBusy(true);
    return chatActions.answer(chatId, askId, body).catch((error: unknown) => {
      setBusy(false);
      if (error instanceof ApiRequestError && error.message === "already-answered") return;
      toast.show("error", t("actionError"));
    });
  };
  return { busy, send };
}

function Approval({
  agent,
  ask,
  busy,
  send,
}: Answering & {
  readonly agent: Agent;
  readonly ask: Extract<Ask, { t: "approval" }>;
}): ReactNode {
  const t = useT(messages);
  const say = useT(stepMessages);
  const title = useId();
  return (
    <section className="chats-card" data-waits aria-labelledby={title}>
      <h3 id={title} className="chats-card__title">
        <Icon name="help" />
        <span>{t(askTitles[ask.actionKind], { name: agent.name })}</span>
      </h3>
      <p className="chats-card__what">{askLine(ask.summary, agent.folder, say)}</p>
      <div className="chats-card__actions chats-card__actions--stack">
        <Button
          variant="primary"
          agentColor={agent.color}
          disabled={busy}
          onClick={() => send({ answer: "allow", remember: false })}
        >
          {t("allow")}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => send({ answer: "deny" })}>
          {t("deny")}
        </Button>
        <Button
          variant="ghost"
          className="chats-card__always"
          disabled={busy}
          onClick={() => send({ answer: "allow", remember: true })}
        >
          {t("allowAlways")}
        </Button>
      </div>
    </section>
  );
}

const noAnswer: ChatAnswer = { selected: [], other: "" };
const isGiven = (answer: ChatAnswer): boolean =>
  answer.selected.length > 0 || (answer.other ?? "").trim() !== "";

function Question({
  question,
  answer,
  onChange,
}: {
  readonly question: ChatQuestion;
  readonly answer: ChatAnswer;
  readonly onChange: (answer: ChatAnswer) => void;
}): ReactNode {
  const t = useT(messages);
  const group = useId();
  const pick = (index: number, on: boolean): void => {
    const others = question.multiSelect ? answer.selected.filter((each) => each !== index) : [];
    onChange({
      selected: on ? [...others, index].sort((a, b) => a - b) : others,
      // One answer only: an option takes the place of the person's own words.
      other: question.multiSelect ? answer.other : "",
    });
  };
  return (
    <fieldset className="chats-question">
      <legend className="chats-question__text">{question.question}</legend>
      {question.options.map((option, index) => (
        <label key={index} className="chats-question__option press">
          <input
            type={question.multiSelect ? "checkbox" : "radio"}
            name={group}
            checked={answer.selected.includes(index)}
            onChange={(event) => {
              pick(index, event.target.checked);
            }}
          />
          <span>
            <span className="chats-question__label">{option.label}</span>
            {option.description !== "" && <span className="chats-question__more">{option.description}</span>}
          </span>
        </label>
      ))}
      <TextField
        label={t("ownAnswer")}
        value={answer.other ?? ""}
        maxLength={10_000}
        onChange={(event) => {
          const other = event.target.value;
          const keeps = question.multiSelect || other.trim() === "";
          onChange({ selected: keeps ? answer.selected : [], other });
        }}
      />
    </fieldset>
  );
}

function Questions({
  agent,
  ask,
  busy,
  send,
}: Answering & {
  readonly agent: Agent;
  readonly ask: Extract<Ask, { t: "questions" }>;
}): ReactNode {
  const t = useT(messages);
  const title = useId();
  const [answers, setAnswers] = useState<readonly ChatAnswer[]>(() => ask.questions.map(() => noAnswer));
  const [submitting, setSubmitting] = useState(false);
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    if (busy || !answers.every(isGiven)) return;
    setSubmitting(true);
    void send({ answer: "answers", answers: [...answers] }).finally(() => {
      setSubmitting(false);
    });
  };
  return (
    <form className="chats-card" data-waits aria-labelledby={title} onSubmit={submit}>
      <h3 id={title} className="chats-card__title">
        <Icon name="help" />
        <span>{t("questionsTitle", { name: agent.name })}</span>
      </h3>
      {ask.questions.map((question, index) => (
        <Question
          key={index}
          question={question}
          answer={answers[index] ?? noAnswer}
          onChange={(answer) => {
            setAnswers((before) => before.map((each, place) => (place === index ? answer : each)));
          }}
        />
      ))}
      <div className="chats-card__actions">
        <Button
          type="submit"
          variant="primary"
          agentColor={agent.color}
          busy={submitting}
          disabled={busy || !answers.every(isGiven)}
        >
          {t("sendAnswers")}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={() => send({ answer: "skip" })}>
          {t("skip")}
        </Button>
      </div>
    </form>
  );
}

const outcomes: Readonly<Record<NonNullable<Ask["outcome"]>, Key | null>> = {
  allowed: "allowed",
  denied: "denied",
  answered: null,
  skipped: "skipped",
  expired: "askExpired",
  stopped: "askStopped",
};

function answerWords(question: ChatQuestion, answer: ChatAnswer | undefined): string {
  const own = (answer?.other ?? "").trim();
  const picked = (answer?.selected ?? []).map((index) => question.options[index]?.label ?? "");
  return [...picked, ...(own === "" ? [] : [own])].join(", ");
}

// A card that waits for the person, or one quiet line about how it ended.
export function AskCard({
  chatId,
  agent,
  ask,
}: {
  readonly chatId: string;
  readonly agent: Agent;
  readonly ask: Ask;
}): ReactNode {
  const t = useT(messages);
  const say = useT(stepMessages);
  const answering = useAnswer(chatId, ask.id);
  // The buttons go away with the answer. The keyboard goes on from the line that takes their place.
  const line = useRef<HTMLDivElement>(null);
  const { busy } = answering;
  const settled = ask.outcome !== null;
  useEffect(() => {
    if (settled && busy) line.current?.focus({ preventScroll: true });
  }, [settled, busy]);
  if (ask.outcome === null) {
    return ask.t === "approval" ? (
      <Approval agent={agent} ask={ask} {...answering} />
    ) : (
      <Questions agent={agent} ask={ask} {...answering} />
    );
  }
  const key = outcomes[ask.outcome];
  const good = ask.outcome === "allowed" || ask.outcome === "answered";
  const lines =
    ask.t === "approval"
      ? [{ about: askLine(ask.summary, agent.folder, say), words: key === null ? "" : t(key) }]
      : ask.questions.map((question, index) => ({
          about: question.question,
          words: key === null ? answerWords(question, ask.answers?.[index]) : t(key),
        }));
  return (
    <div ref={line} className="chats-settled" tabIndex={-1}>
      <Icon name={good ? "check" : "close"} size={18} />
      <div>
        {lines.map((line, index) => (
          <p key={index}>
            <span className="chats-settled__about">{line.about}</span>
            <strong>{line.words}</strong>
          </p>
        ))}
      </div>
    </div>
  );
}
