import { useId, type Ref, type ReactNode } from "react";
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
          // The letters are pictures, so the cursor always stands after the last one.
          onSelect={(event) => {
            const field = event.currentTarget;
            const end = field.value.length;
            if (field.selectionStart === field.selectionEnd && field.selectionEnd !== end)
              field.setSelectionRange(end, end);
          }}
        />
        {Array.from({ length: codeLength }, (_, index) => (
          <span
            key={index}
            aria-hidden="true"
            className="remote-code-field__box"
            data-next={index === Math.min(value.length, codeLength - 1)}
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
