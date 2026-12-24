import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";
import { selectKey } from "./select-keys.ts";

export interface SelectItem {
  readonly id: string;
  readonly label: string;
  // What it means, in a line or two below its name.
  readonly text?: string;
}

export interface SelectProps {
  // Names the list for a screen reader. `showLabel` also writes it at the top of the open list.
  readonly label: string;
  readonly items: readonly SelectItem[];
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly icon?: IconName;
  readonly showLabel?: boolean;
  // The list opens above the button, for a button at the foot of the screen.
  readonly up?: boolean;
  // No border, for a button inside a box.
  readonly quiet?: boolean;
  // The side of the button where a list that is wider starts.
  readonly align?: "start" | "end";
  readonly className?: string;
}

// One choice among several, in a list that opens. Never use the `<select>` of the browser: its list has
// the look of the system. With room for all of them in sight, use Choice. The focus stays on the button,
// and `aria-activedescendant` tells a screen reader which option is marked.
export function Select(props: SelectProps): ReactNode {
  const { label, items, value, onChange, icon, align = "start", className, showLabel, up, quiet } = props;
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLDivElement>(null);
  const chosen = Math.max(
    items.findIndex((item) => item.id === value),
    0,
  );
  // The marked option, or null while the list is closed.
  const [active, setActive] = useState<number | null>(null);
  const open = active !== null;
  const close = (): void => {
    setActive(null);
  };
  const pick = (index: number): void => {
    close();
    const item = items[index];
    if (item !== undefined && item.id !== value) onChange(item.id);
  };

  // On a phone, a tap beside the list may leave the focus where it is.
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent): void => {
      if (event.target instanceof Node && root.current?.contains(event.target) !== true) setActive(null);
    };
    document.addEventListener("pointerdown", away);
    return () => {
      document.removeEventListener("pointerdown", away);
    };
  }, [open]);

  // A long list scrolls, and so does a dialog around it.
  useEffect(() => {
    if (active !== null)
      root.current?.querySelector(".ui-select__option--active")?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const labels = items.map((item) => item.label);
    const step = selectKey(event.key, { open, active: active ?? chosen, labels });
    if (step === null) return;
    // Escape must not also close a dialog around the list.
    event.preventDefault();
    event.stopPropagation();
    if (step.do === "close") close();
    else if (step.do === "pick") pick(step.active);
    else setActive(step.active);
  };

  return (
    <div ref={root} className={cx("ui-select", className)}>
      <div
        ref={button}
        role="combobox"
        tabIndex={0}
        className={cx("ui-select__button press", quiet && "ui-select__button--quiet")}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}list`}
        aria-activedescendant={open ? `${id}${String(active)}` : undefined}
        onClick={() => {
          button.current?.focus();
          setActive(open ? null : chosen);
        }}
        onKeyDown={onKeyDown}
        onBlur={close}
      >
        {icon !== undefined && <Icon name={icon} size={18} />}
        <span className="ui-select__value">{items[chosen]?.label}</span>
        <Icon name="chevron-down" size={16} />
      </div>
      <div
        id={`${id}list`}
        role="listbox"
        aria-label={label}
        className={cx(
          "ui-select__list",
          align === "end" && "ui-select__list--end",
          up && "ui-select__list--up",
        )}
        hidden={!open}
        // A press here keeps the focus on the button.
        onMouseDown={(event) => {
          event.preventDefault();
        }}
      >
        {showLabel === true && (
          <p className="ui-select__title" aria-hidden="true">
            {label}
          </p>
        )}
        {items.map((item, index) => (
          <div
            key={item.id}
            id={`${id}${String(index)}`}
            role="option"
            aria-selected={index === chosen}
            aria-label={item.label}
            aria-describedby={item.text === undefined ? undefined : `${id}${String(index)}text`}
            className={cx("ui-select__option", index === active && "ui-select__option--active")}
            onMouseMove={() => {
              if (index !== active) setActive(index);
            }}
            onClick={() => {
              pick(index);
            }}
          >
            <span className="ui-select__mark">{index === chosen && <Icon name="check" size={16} />}</span>
            <span>
              {item.label}
              {item.text !== undefined && (
                <span id={`${id}${String(index)}text`} className="ui-select__text">
                  {item.text}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
