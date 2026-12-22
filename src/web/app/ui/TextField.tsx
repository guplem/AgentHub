import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { useT } from "../i18n/index.ts";
import { cx } from "./cx.ts";
import { messages } from "./messages.ts";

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

// How many letters still fit, once the person comes near the limit. Null before that.
export function lettersLeft(value: unknown, maxLength: number | undefined): number | null {
  if (typeof value !== "string" || maxLength === undefined) return null;
  const left = Math.max(0, maxLength - value.length);
  return left <= Math.min(20, maxLength / 4) ? left : null;
}

export function TextField(props: TextFieldProps): ReactNode {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const limitId = `${id}-limit`;
  const t = useT(messages);
  const { label, hint, error, className, multiline = false, ...native } = props;
  const left = lettersLeft(native.value, native.maxLength);
  const describedBy = [
    error === undefined ? "" : errorId,
    hint === undefined ? "" : hintId,
    left === null ? "" : limitId,
  ]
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
      {left !== null && (
        <p id={limitId} className="ui-field__hint">
          {left === 0 ? t("noneLeft") : left === 1 ? t("oneLeft") : t("lettersLeft", { count: left })}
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
