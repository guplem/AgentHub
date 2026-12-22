import {
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
  type ReactNode,
} from "react";
import { cleanCode, codeLength, markAfter, markAt, type Mark } from "./code.ts";

// The code of a new device in four large boxes. It is one field, so typing, paste, a screen reader and
// the delete key work as in any other; the boxes are only its picture. The marked box is the letter that
// the next key replaces, also after a press on it.
export function CodeField({
  ref,
  label,
  value,
  error,
  onChange,
}: {
  readonly ref?: Ref<HTMLInputElement>;
  readonly label: string;
  readonly value: string;
  readonly error?: string | undefined;
  readonly onChange: (code: string) => void;
}): ReactNode {
  const id = useId();
  const errorId = `${id}-error`;
  // Where the cursor or the selection of the field is. The boxes draw it.
  const [[from, to], setPlace] = useState<Mark>([0, 0]);
  const own = useRef<HTMLInputElement>(null);
  useImperativeHandle<HTMLInputElement | null, HTMLInputElement | null>(ref, () => own.current);
  const mark = (place: Mark): void => {
    own.current?.setSelectionRange(...place);
    setPlace(place);
  };
  // React writes the cleaned code into the field, which sends the cursor to its end. This puts it back.
  const next = useRef<Mark | null>(null);
  useLayoutEffect(() => {
    if (next.current !== null) mark(next.current);
    next.current = null;
  });
  // A wrong code is marked whole: the right one, typed or pasted, then takes its place.
  useEffect(() => {
    if (error === undefined || own.current === null) return;
    own.current.focus();
    own.current.select();
    setPlace([0, own.current.value.length]);
  }, [error]);
  return (
    <div className="ui-field remote-code-field">
      <label htmlFor={id} className="ui-field__label">
        {label}
      </label>
      <div className="remote-code-field__boxes" data-wrong={error !== undefined}>
        <input
          ref={own}
          id={id}
          type="text"
          inputMode="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="remote-code-field__input"
          value={value}
          aria-invalid={error !== undefined || undefined}
          aria-describedby={error === undefined ? undefined : errorId}
          onChange={(event) => {
            const typed = event.target.value;
            const code = cleanCode(typed);
            next.current = markAfter(code, cleanCode(typed.slice(0, event.target.selectionEnd ?? 0)).length);
            // Draws the field again also when the code is the same, so the mark never waits for later.
            setPlace([...next.current]);
            onChange(code);
          }}
          onKeyDown={(event) => {
            const step = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: value.length }[event.key];
            if (step === undefined || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey)
              return;
            event.preventDefault();
            mark(markAt(value, step));
          }}
          onClick={({ clientX, currentTarget: field }) => {
            const { left, width } = field.getBoundingClientRect();
            mark(markAt(value, Math.floor(((clientX - left) / width) * codeLength)));
          }}
          onSelect={({ currentTarget: field }) => {
            setPlace([field.selectionStart ?? 0, field.selectionEnd ?? 0]);
          }}
        />
        {Array.from({ length: codeLength }, (_, index) => (
          <span
            key={index}
            aria-hidden="true"
            className="remote-code-field__box"
            data-next={from === to ? index === Math.min(from, codeLength - 1) : index >= from && index < to}
          >
            {value[index] ?? ""}
          </span>
        ))}
      </div>
      {error !== undefined && (
        <p id={errorId} className="ui-field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
