import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { directId, type Agent, type AgentLayout, type Skill } from "../../../shared/agents.ts";
import { maxMessageFiles, maxUploadBytes } from "../../../shared/chats.ts";
import type { Level } from "../../../shared/levels.ts";
import { useT } from "../../app/i18n/index.ts";
import { skillLabel } from "../../app/names.ts";
import { Button, Icon, Spinner, useToast, type IconName, type Press } from "../../app/ui/index.ts";
import { fileIcon } from "../agents/index.tsx";
import { attachFile } from "./data.ts";
import { drafts, emptyDraft, isEmptyDraft, pastesFiles, useDraft, type Draft } from "./drafts.ts";
import { LevelPicker } from "./LevelPicker.tsx";
import { messages } from "./messages.ts";
import { useToastsAbove } from "./toasts-above.ts";
import { fileName } from "./view.ts";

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

// A thing beside the text that goes with it, such as a file, and the way to take it out.
function Piece({
  icon,
  words,
  remove,
  onRemove,
}: {
  readonly icon: IconName;
  readonly words: string;
  readonly remove: string;
  readonly onRemove: () => void;
}): ReactNode {
  return (
    <li className="chats-composer__file">
      <Icon name={icon} size={18} />
      <span className="chats-composer__name">{words}</span>
      <button type="button" aria-label={remove} onClick={onRemove}>
        <Icon name="close" size={16} />
      </button>
    </li>
  );
}

// Where the person writes: the skills of the agent, the picked skill and the attached files, the text,
// and the buttons. Nothing goes out before the person sends it.
export function Composer({
  agent,
  layout,
  draftKey,
  level,
  running,
  answers,
  showSkills,
  autoFocus,
  onSend,
  onStop,
}: {
  readonly agent: Agent;
  readonly layout: AgentLayout | null;
  // Where the unsent text is kept.
  readonly draftKey: string;
  // How much intelligence the last message of the chat used.
  readonly level: Level;
  readonly running: boolean;
  // The text answers the question that waits in the chat.
  readonly answers: boolean;
  // False while something waits for the person: the skills would only be in the way.
  readonly showSkills: boolean;
  readonly autoFocus: boolean;
  readonly onSend: (message: Draft) => void;
  readonly onStop: Press;
}): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const draft = useDraft(draftKey);
  // The names of the files that are on their way to the agent's folder.
  const [coming, setComing] = useState<readonly string[]>([]);
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const element = box.current;
    if (!autoFocus || !hasKeyboard() || element === null) return;
    element.focus();
    // After a prepared text, where the person goes on.
    element.setSelectionRange(element.value.length, element.value.length);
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
    // Works also when the person went to another page meanwhile: the draft is kept outside the box.
    drafts().keep(draftKey, update(drafts().read(draftKey)));
  };
  const empty = isEmptyDraft(draft);
  const send = (): void => {
    if (empty || coming.length > 0) return;
    change(() => emptyDraft);
    onSend({ ...draft, level: draft.level ?? level });
  };
  // With a skill or a file it is a message, which waits.
  const answering = answers && draft.skill === null && draft.files.length === 0;
  const plain = agent.id === directId ? "directPlaceholder" : "placeholder";
  const placeholder = t(answering ? "placeholderAnswer" : draft.skill === null ? plain : "placeholderSkill");
  const attach = async (files: readonly File[]): Promise<void> => {
    for (const file of files) {
      if (drafts().read(draftKey).files.length >= maxMessageFiles) {
        toast.show("error", t("attachMany", { count: maxMessageFiles }));
        return;
      }
      if (file.size > maxUploadBytes) {
        toast.show("error", t("attachBig", { name: file.name }));
        continue;
      }
      setComing((before) => [...before, file.name]);
      const result = await attachFile(agent.id, file);
      setComing((before) => before.filter((_, index) => index !== before.indexOf(file.name)));
      if (typeof result === "string")
        toast.show("error", t(result === "too-big" ? "attachBig" : "attachError", { name: file.name }));
      else change((before) => ({ ...before, files: [...before.files, result.path] }));
    }
  };
  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || !hasKeyboard()) return;
    event.preventDefault();
    send();
  };

  return (
    <div
      ref={place}
      className={draft.prepared === "first" ? "chats-composer chats-composer--first" : "chats-composer"}
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        void attach([...event.dataTransfer.files]);
      }}
    >
      <Skills
        skills={showSkills && draft.prepared === null && draft.skill === null ? (layout?.skills ?? []) : []}
        onPick={(skill) => {
          change((before) => ({ ...before, skill: { name: skill.name, path: skill.path } }));
          // On a phone the keyboard would cover the chat, and the button to send is right there.
          if (hasKeyboard()) box.current?.focus();
        }}
      />
      <div className="chats-composer__box">
        {(draft.skill !== null || draft.files.length > 0 || coming.length > 0) && (
          <ul className="chats-composer__files">
            {draft.skill !== null && (
              <Piece
                icon="sparkles"
                words={skillLabel(draft.skill.name)}
                remove={t("removeSkill", { name: skillLabel(draft.skill.name) })}
                onRemove={() => {
                  change((before) => ({ ...before, skill: null }));
                }}
              />
            )}
            {draft.files.map((path) => (
              <Piece
                key={path}
                icon={fileIcon(fileName(path))}
                words={fileName(path)}
                remove={t("removeFile", { name: fileName(path) })}
                onRemove={() => {
                  change((before) => ({ ...before, files: before.files.filter((each) => each !== path) }));
                }}
              />
            ))}
            {coming.map((name, index) => (
              <li key={`coming-${String(index)}`} className="chats-composer__file">
                <Spinner size={18} />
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
            aria-label={t(answering ? "placeholderAnswer" : plain)}
            placeholder={placeholder}
            value={draft.text}
            onChange={(event) => {
              const text = event.target.value;
              // Once the person empties the box, nothing prepared is left in it.
              change((before) => ({ ...before, text, prepared: text === "" ? null : before.prepared }));
            }}
            onKeyDown={onKey}
            onPaste={(event) => {
              const files = [...event.clipboardData.files];
              const words = event.clipboardData.getData("text/plain");
              if (
                !pastesFiles(
                  files.map((file) => file.name),
                  words,
                )
              )
                return;
              event.preventDefault();
              void attach(files);
            }}
          />
          {!answers && (
            <LevelPicker
              value={draft.level ?? level}
              onChange={(picked) => {
                change((before) => ({ ...before, level: picked }));
              }}
            />
          )}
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
              {...(draft.prepared === null || draft.prepared === "open"
                ? {}
                : { className: "chats-send--ready" })}
              label={t("send")}
              disabled={empty || coming.length > 0}
              onClick={() => {
                send();
                box.current?.focus();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
