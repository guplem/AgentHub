import { useId, type ReactNode } from "react";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";

export interface ChoiceItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: IconName;
}

export interface ChoiceProps {
  readonly label: string;
  readonly items: readonly ChoiceItem[];
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly className?: string;
}

// One choice among a few, as pills: a group of native radio buttons, so the keyboard and screen
// readers work as people expect. Use it for a setting; use Tabs to switch between views.
export function Choice({ label, items, value, onChange, className }: ChoiceProps): ReactNode {
  const name = useId();
  return (
    <fieldset className={cx("ui-choice", className)}>
      <legend className="ui-choice__legend">{label}</legend>
      <div className="ui-choice__items">
        {items.map((item) => (
          <label key={item.id} className="ui-choice__item press">
            <input
              type="radio"
              className="ui-choice__input"
              name={name}
              value={item.id}
              checked={item.id === value}
              onChange={() => {
                onChange(item.id);
              }}
            />
            {item.icon !== undefined && <Icon name={item.icon} size={18} />}
            <span>{item.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
