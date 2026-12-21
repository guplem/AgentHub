import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { cx } from "./cx.ts";

interface FieldBase {
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
}

interface SingleLine extends FieldBase, Omit<ComponentPropsWithRef<"input">, "children"> {
  readonly multiline?: false;
}

interface MultiLine extends FieldBase, Omit<ComponentPropsWithRef<"textarea">, "children"> {
  readonly multiline: true;
}

export type TextFieldProps = SingleLine | MultiLine;

export function TextField(props: TextFieldProps): ReactNode {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const { label, hint, error, className, multiline = false, ...native } = props;
  const describedBy = [error === undefined ? "" : errorId, hint === undefined ? "" : hintId]
    .filter(Boolean)
    .join(" ");
  const shared = {
    id,
    "aria-invalid": error === undefined ? undefined : true,
    "aria-describedby": describedBy === "" ? undefined : describedBy,
    className: cx(
      "ui-field__control",
      multiline && "ui-field__control--multiline",
      error !== undefined && "ui-field__control--error",
    ),
  };
  return (
    <div className={cx("ui-field", className)}>
      <label htmlFor={id} className="ui-field__label">
        {label}
      </label>
      {props.multiline === true ? (
        <textarea rows={4} {...(native as ComponentPropsWithRef<"textarea">)} {...shared} />
      ) : (
        <input type="text" {...(native as ComponentPropsWithRef<"input">)} {...shared} />
      )}
      {hint !== undefined && (
        <p id={hintId} className="ui-field__hint">
          {hint}
        </p>
      )}
      {error !== undefined && (
        <p id={errorId} className="ui-field__error">
          {error}
        </p>
      )}
    </div>
  );
}
