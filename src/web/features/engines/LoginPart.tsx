import { useEffect, useState, type ReactNode } from "react";
import type { EngineInfo, LoginInput, LoginOption, LoginStep } from "../../../shared/engine-setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Card, Disclosure, Icon, Spinner, TextField } from "../../app/ui/index.ts";
import { engineActions } from "./data.ts";
import { engineKeys, loginChoices, optionKeys } from "./flow.ts";
import { messages } from "./messages.ts";
import { Problem } from "./Problem.tsx";

type T = ReturnType<typeof useT<keyof (typeof messages)["en"]>>;

function CopyCode({ code, t }: { readonly code: string; readonly t: T }): ReactNode {
  const [copied, setCopied] = useState(false);
  // A phone that opens Agent Hub by a plain local address has no clipboard: the code stays to read.
  const canCopy = typeof navigator !== "undefined" && "clipboard" in navigator && window.isSecureContext;
  return (
    <div className="engine-code">
      <p className="page__note">{t("typeCode")}</p>
      <p className="engine-code__value">{code}</p>
      {canCopy && (
        <Button
          variant="secondary"
          size="sm"
          icon={copied ? "check" : "copy"}
          onClick={() => {
            navigator.clipboard.writeText(code).then(
              () => {
                setCopied(true);
              },
              () => undefined,
            );
          }}
        >
          {copied ? t("copied") : t("copy")}
        </Button>
      )}
    </div>
  );
}

// One field and its Send button, for a pasted code or key.
function Answer(props: {
  readonly label: string;
  readonly hint: string;
  readonly secret: boolean;
  readonly error?: string;
  readonly t: T;
  readonly onSend: (value: string) => Promise<void>;
}): ReactNode {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || value.trim() === "") return;
        setBusy(true);
        void props.onSend(value.trim()).finally(() => {
          setBusy(false);
          setValue("");
        });
      }}
    >
      <TextField
        label={props.label}
        hint={props.hint}
        {...(props.error === undefined ? {} : { error: props.error })}
        value={value}
        type={props.secret ? "password" : "text"}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          setValue(event.target.value);
        }}
      />
      <Button variant="primary" type="submit" busy={busy} disabled={value.trim() === ""}>
        {props.t("send")}
      </Button>
    </form>
  );
}

// Draws one login step of any engine, and sends the person's answer.
export function LoginPart({ engine }: { readonly engine: EngineInfo }): ReactNode {
  const t = useT(messages);
  const name = t(engineKeys[engine.name].name);
  const [failed, setFailed] = useState(false);
  // True while one answer is on its way: a second tap waits.
  const [sending, setSending] = useState(false);
  const step: LoginStep = engine.login;
  // A new step clears an old "that did not work".
  useEffect(() => {
    setFailed(false);
  }, [step.step]);
  const act = (work: Promise<unknown>): Promise<void> => {
    setSending(true);
    return work
      .then(
        () => {
          setFailed(false);
        },
        () => {
          setFailed(true);
        },
      )
      .finally(() => {
        setSending(false);
      });
  };
  const start = (): void => {
    void act(engineActions.startLogin(engine.name));
  };
  const answer = (input: LoginInput): Promise<void> =>
    sending ? Promise.resolve() : act(engineActions.answer(engine.name, input));
  // "expired": the code is used up, so the login page must give a new one.
  const problem =
    "problem" in step && step.problem !== undefined
      ? t(step.problem === "expired" ? "problemNewCode" : "problemWrongCode")
      : undefined;
  const choices = loginChoices(engine.name, step.step === "choose" ? step.options : []);
  const choice = (option: LoginOption): ReactNode => {
    const words = optionKeys[engine.name]?.[option.id];
    return (
      <Card
        as="button"
        key={option.id}
        className="engine-option"
        disabled={sending}
        onClick={() => {
          void answer({ kind: "choose", option: option.id });
        }}
      >
        <span className="engine-card__name">{words === undefined ? option.label : t(words.name)}</span>
        <span className="engine-card__need">
          {t(words?.note ?? (option.needs === "key" ? "withKey" : "withAccount"))}
        </span>
      </Card>
    );
  };
  return (
    <div className="stack">
      <h2 className="page__heading">{t("loginTitle", { name })}</h2>
      {failed && <p role="alert">{t("actionFailed")}</p>}
      {(step.step === "idle" || step.step === "done") && (
        <>
          <p>{t("loginText", { name })}</p>
          <Button variant="primary" busy={sending} onClick={start}>
            {t("logIn")}
          </Button>
        </>
      )}
      {step.step === "choose" && (
        <div className="stack" role="group" aria-label={t("howLogin")}>
          <p>{t("howLogin")}</p>
          {choices.first.map(choice)}
          {choices.more.length > 0 && (
            <Disclosure label={t("moreWays")}>{choices.more.map(choice)}</Disclosure>
          )}
        </div>
      )}
      {step.step === "open-url" && (
        <div className="stack">
          {engine.name === "codex" && step.code !== null && <p>{t("codexCodeFirst")}</p>}
          {/* Where to open it comes first: a page that only this computer can finish is no use on a phone. */}
          <p>{step.where === "this-computer" ? t("thisComputer") : t("anyDevice")}</p>
          <a
            className={`ui-button ui-button--${step.where === "this-computer" ? "secondary" : "primary"} ui-button--md`}
            href={step.url}
            aria-label={t("opensNewTab", { label: t("openPage") })}
            target="_blank"
            rel="noreferrer"
          >
            <Icon name="external-link" size={20} />
            <span className="ui-button__text">{t("openPage")}</span>
          </a>
          {step.code !== null && <CopyCode code={step.code} t={t} />}
          {step.then === "paste" ? (
            <Answer
              label={t("codeLabel")}
              hint={t("codeHint")}
              secret={false}
              {...(problem === undefined ? {} : { error: problem })}
              t={t}
              onSend={(code) => answer({ kind: "code", code })}
            />
          ) : (
            <p className="engine-waiting" aria-live="polite">
              <Spinner decorative />
              <span>{t("waiting")}</span>
            </p>
          )}
        </div>
      )}
      {step.step === "enter-key" && (
        <div className="stack">
          {step.url !== null && (
            <a
              className="ui-button ui-button--secondary ui-button--md"
              href={step.url}
              target="_blank"
              rel="noreferrer"
            >
              <Icon name="external-link" size={20} />
              <span className="ui-button__text">{t("makeKey")}</span>
            </a>
          )}
          <Answer
            label={t("keyLabel", { name: step.label })}
            hint={t("keyHint")}
            secret
            {...(problem === undefined ? {} : { error: problem })}
            t={t}
            onSend={(key) => answer({ kind: "key", key })}
          />
        </div>
      )}
      {step.step === "waiting" && (
        <p className="engine-waiting" aria-live="polite">
          <Spinner decorative />
          <span>{step.where === "this-computer" ? t("waitingHere") : t("waiting")}</span>
        </p>
      )}
      {step.step === "failed" && <Problem problem={step.problem} detail={step.detail} onRetry={start} />}
      {step.step !== "idle" && step.step !== "done" && step.step !== "failed" && (
        <Button
          variant="ghost"
          onClick={() => {
            void act(engineActions.cancelLogin(engine.name));
          }}
        >
          {t("cancel")}
        </Button>
      )}
    </div>
  );
}
