import { useId, useState, type Ref, type ReactNode } from "react";
import { cleanCode, codeLength } from "./code.ts";

// The code of a new device in four large boxes. It is one field, so typing, paste, a screen reader and
// the delete key work as in any other; the boxes are only its picture.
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
  const [[from, to], setPlace] = useState<readonly [number, number]>([0, 0]);
  return (
    <div className="ui-field remote-code-field">
      <label htmlFor={id} className="ui-field__label">
        {label}
      </label>
      <div className="remote-code-field__boxes" data-wrong={error !== undefined}>
        <input
          ref={ref}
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
            onChange(cleanCode(event.target.value));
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
