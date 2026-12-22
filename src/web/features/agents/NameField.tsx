import { useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { TextField } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";
import { SaveNote } from "./SaveNote.tsx";
import { nameAfter, nameToSave, type SaveState } from "./saving.ts";

const restMs = 800;

// The name of an agent. It saves by itself: when the typing rests, when the person leaves the field,
// and when they leave the page.
export function NameField({
  saved,
  state,
  onSave,
}: {
  readonly saved: string;
  readonly state: SaveState | undefined;
  readonly onSave: (name: string) => void;
}): ReactNode {
  const t = useT(messages);
  const [text, setText] = useState(saved);
  const empty = text.trim() === "";
  // The name that went out last, so no name goes out twice.
  const sent = useRef(saved);
  const before = useRef(saved);
  const send = useRef((): void => undefined);
  useEffect(() => {
    send.current = () => {
      const name = nameToSave(text, sent.current);
      if (name === null) return;
      sent.current = name;
      onSave(name);
    };
  });
  useEffect(() => {
    const last = before.current;
    before.current = saved;
    sent.current = saved;
    setText((shown) => nameAfter(shown, last, saved));
  }, [saved]);
  // A name that did not arrive may go out again.
  useEffect(() => {
    if (state === "error") sent.current = before.current;
  }, [state]);
  useEffect(() => {
    const timer = setTimeout(() => {
      send.current();
    }, restMs);
    return () => {
      clearTimeout(timer);
    };
  }, [text]);
  useEffect(() => {
    const leave = (): void => {
      send.current();
    };
    addEventListener("pagehide", leave);
    return () => {
      removeEventListener("pagehide", leave);
      leave();
    };
  }, []);
  return (
    <form
      className="agents-settings__name"
      onSubmit={(event) => {
        event.preventDefault();
        send.current();
      }}
    >
      <TextField
        label={t("name")}
        value={text}
        maxLength={80}
        {...(empty ? { error: t("nameNeeded") } : {})}
        onChange={(event) => {
          setText(event.target.value);
        }}
        onBlur={() => {
          send.current();
          // An agent always has a name: the last one comes back.
          if (empty) setText(saved);
        }}
      />
      {!empty && <SaveNote state={state} />}
    </form>
  );
}
