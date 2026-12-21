import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { agentColors, type AgentColor } from "../../../shared/agent-colors.ts";
import { agentIcons, type AgentIcon } from "../../../shared/agents.ts";
import { useT } from "../../app/i18n/index.ts";
import { Icon } from "../../app/ui/index.ts";
import { pickerMessages } from "./pickers-messages.ts";

interface RoundChoiceProps<T extends string> {
  readonly label: string;
  readonly options: readonly T[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly name: (value: T) => string;
  readonly draw: (value: T, selected: boolean) => ReactNode;
  readonly style?: (value: T) => CSSProperties;
}

// A row of round buttons where one is chosen, such as the colours of an agent. Arrow keys move.
function RoundChoice<T extends string>({
  label,
  options,
  value,
  onChange,
  name,
  draw,
  style,
}: RoundChoiceProps<T>): ReactNode {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (step === 0) return;
    event.preventDefault();
    const index = (options.indexOf(value) + step + options.length) % options.length;
    const next = options[index];
    if (next === undefined) return;
    onChange(next);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[index]?.focus();
  };
  return (
    <div className="agents-round">
      <p className="agents-round__label">{label}</p>
      <div role="radiogroup" aria-label={label} className="agents-round__row" onKeyDown={onKeyDown}>
        {options.map((option) => {
          const selected = option === value;
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={name(option)}
              title={name(option)}
              tabIndex={selected ? 0 : -1}
              className="agents-round__item"
              style={style?.(option)}
              onClick={() => {
                onChange(option);
              }}
            >
              {draw(option, selected)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const agentStyle = (color: AgentColor): CSSProperties =>
  ({
    "--swatch-bg": `var(--agent-${color}-bg)`,
    "--swatch-ink": `var(--agent-${color}-ink)`,
  }) as CSSProperties;

export function ColorPicker({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  readonly value: AgentColor;
  readonly onChange: (color: AgentColor) => void;
}): ReactNode {
  const t = useT(pickerMessages);
  return (
    <RoundChoice
      label={label}
      options={agentColors}
      value={value}
      onChange={onChange}
      name={(color) => t(color)}
      style={agentStyle}
      draw={(_color, selected) => (
        <span className="agents-round__swatch">{selected && <Icon name="check" size={20} />}</span>
      )}
    />
  );
}

export function IconPicker({
  label,
  color,
  value,
  onChange,
}: {
  readonly label: string;
  readonly color: AgentColor;
  readonly value: AgentIcon;
  readonly onChange: (icon: AgentIcon) => void;
}): ReactNode {
  const t = useT(pickerMessages);
  return (
    <RoundChoice
      label={label}
      options={agentIcons}
      value={value}
      onChange={onChange}
      name={(icon) => t(icon)}
      style={() => agentStyle(color)}
      draw={(icon) => (
        <span className="agents-round__swatch agents-round__swatch--icon">
          <Icon name={icon} size={22} />
        </span>
      )}
    />
  );
}
