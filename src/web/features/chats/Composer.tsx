import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Agent, AgentLayout, Skill } from "../../../shared/agents.ts";
import { maxUploadBytes, type ChatSkill } from "../../../shared/chats.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Icon, Spinner, useToast } from "../../app/ui/index.ts";
import { fileIcon } from "../agents/index.tsx";
import { attachFile } from "./data.ts";
import { emptyDraft, keepDraft, readDraft, type Draft } from "./drafts.ts";
import { messages } from "./messages.ts";
import { useToastsAbove } from "./toasts-above.ts";
import { fileName, skillLabel } from "./view.ts";

export interface Outgoing extends Draft {
  readonly skill: ChatSkill | null;
}

// On a phone, Enter makes a new line: the send button is right there.
const hasKeyboard = (): boolean => matchMedia("(hover: hover) and (pointer: fine)").matches;

function Skills({
  skills,
  onPick,
}: {
  readonly skills: readonly Skill[];
  readonly onPick: (skill: Skill) => void;
}): ReactNode {
  const t = useT(messages);
  if (skills.length === 0) return null;
  return (
    <div className="chats-skills" role="group" aria-label={t("skills")}>
      {skills.map((skill) => (
        <button
          key={skill.path}
          type="button"
          className="chats-skills__item"
          title={skill.description}
          onClick={() => {
            onPick(skill);
          }}
        >
          {skillLabel(skill.name)}
        </button>
      ))}
    </div>
  );
}

// Where the person writes: the skills of the agent, the attached files, the text, and the buttons.
export function Composer({
  agent,
  layout,
  draftKey,
  running,
  autoFocus,
  onSend,
  onStop,
}: {
  readonly agent: Agent;
  readonly layout: AgentLayout | null;
  // Where the unsent text is kept.
  readonly draftKey: string;
  readonly running: boolean;
  readonly autoFocus: boolean;
  readonly onSend: (message: Outgoing) => void;
  readonly onStop: () => void;
}): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(() => readDraft(draftKey));
  const newest = useRef(draft);
  // The names of the files that are on their way to the agent's folder.
  const [coming, setComing] = useState<readonly string[]>([]);
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (autoFocus && hasKeyboard()) box.current?.focus();
  }, [autoFocus]);
  const place = useRef<HTMLDivElement>(null);
  useToastsAbove(place);
  // The box grows with its text, up to the limit of the style sheet.
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    element.style.height = "auto";
    element.style.height = `${String(element.scrollHeight)}px`;
  }, [draft.text]);

  const change = (update: (before: Draft) => Draft): void => {
    // Written at once, not when React draws: sending may take this composer away before that.
    const next = update(newest.current);
    newest.current = next;
    keepDraft(draftKey, next);
    setDraft(next);
  };
  const empty = draft.text.trim() === "" && draft.files.length === 0;
  const send = (skill: ChatSkill | null): void => {
    if ((empty && skill === null) || coming.length > 0) return;
    const sent = { ...draft, skill };
    change(() => emptyDraft);
    onSend(sent);
  };
  const attach = async (files: readonly File[]): Promise<void> => {
    for (const file of files) {
      if (file.size > maxUploadBytes) {
        toast.show("error", t("attachBig", { name: file.name }));
        continue;
      }
      setComing((before) => [...before, file.name]);
      const result = await attachFile(agent.id, file);
      setComing((before) => before.filter((_, index) => index !== before.indexOf(file.name)));
      if (typeof result === "string")
        toast.show("error", t(result === "too-big" ? "attachBig" : "attachError", { name: file.name }));
      else if (alive.current) change((before) => ({ ...before, files: [...before.files, result.path] }));
      else {
        // The person went to another page meanwhile: the file waits in the draft.
        const kept = readDraft(draftKey);
        keepDraft(draftKey, { ...kept, files: [...kept.files, result.path] });
      }
    }
  };
  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || !hasKeyboard()) return;
    event.preventDefault();
    send(null);
  };

  return (
    <div
      ref={place}
      className="chats-composer"
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        void attach([...event.dataTransfer.files]);
      }}
    >
      <Skills
        skills={layout?.skills ?? []}
        onPick={(skill) => {
          send({ name: skill.name, path: skill.path });
        }}
      />
      <div className="chats-composer__box">
        {(draft.files.length > 0 || coming.length > 0) && (
          <ul className="chats-composer__files">
            {draft.files.map((path) => (
              <li key={path} className="chats-composer__file">
                <Icon name={fileIcon(fileName(path))} size={18} />
                <span className="chats-composer__name">{fileName(path)}</span>
                <button
                  type="button"
                  aria-label={t("removeFile", { name: fileName(path) })}
                  onClick={() => {
                    change((before) => ({ ...before, files: before.files.filter((each) => each !== path) }));
                  }}
                >
                  <Icon name="close" size={16} />
                </button>
              </li>
            ))}
            {coming.map((name, index) => (
              <li key={`coming-${String(index)}`} className="chats-composer__file">
                <Spinner size={18} decorative />
                <span className="chats-composer__name">{t("attaching", { name })}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="chats-composer__row">
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";
              void attach(files);
            }}
          />
          <Button
            iconOnly
            variant="ghost"
            icon="paperclip"
            label={t("attach")}
            onClick={() => {
              picker.current?.click();
            }}
          />
          <textarea
            ref={box}
            className="chats-composer__text"
            rows={1}
            aria-label={t("placeholder")}
            placeholder={t("placeholder")}
            value={draft.text}
            onChange={(event) => {
              const text = event.target.value;
              change((before) => ({ ...before, text }));
            }}
            onKeyDown={onKey}
            onPaste={(event) => {
              const files = [...event.clipboardData.files];
              if (files.length === 0) return;
              event.preventDefault();
              void attach(files);
            }}
          />
          {running && (
            <Button variant="secondary" icon="stop" className="chats-stop" onClick={onStop}>
              {t("stop")}
            </Button>
          )}
          {(!running || !empty) && (
            <Button
              iconOnly
              variant="primary"
              agentColor={agent.color}
              icon="arrow-up"
              label={t("send")}
              disabled={empty || coming.length > 0}
              onClick={() => {
                send(null);
                box.current?.focus();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
