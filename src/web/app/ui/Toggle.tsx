import { useId, type ReactNode } from "react";
import { cx } from "./cx.ts";
import { Icon } from "./Icon.tsx";

export interface ToggleProps {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly label: string;
  readonly description?: string;
  readonly disabled?: boolean;
  readonly className?: string;
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className,
}: ToggleProps): ReactNode {
  const id = useId();
  const labelId = `${id}-label`;
  const descriptionId = `${id}-description`;
  return (
    <div className={cx("ui-toggle", disabled && "ui-toggle--disabled", className)}>
      <span className="ui-toggle__text">
        <span id={labelId} className="ui-toggle__label">
          {label}
        </span>
        {description !== undefined && (
          <span id={descriptionId} className="ui-toggle__description">
            {description}
          </span>
        )}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={description === undefined ? undefined : descriptionId}
        disabled={disabled}
        className="ui-toggle__switch"
        onClick={() => {
          onChange(!checked);
        }}
      >
        <span className="ui-toggle__thumb">
          <Icon name={checked ? "check" : "close"} size={16} />
        </span>
      </button>
    </div>
  );
}
