import { useId, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { AgentColor } from "../../../shared/agent-colors.ts";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";

export interface TabItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: IconName;
}

export interface TabsProps {
  readonly items: readonly TabItem[];
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly agentColor?: AgentColor;
  // Names the group of tabs for a screen reader.
  readonly label?: string;
  readonly className?: string;
}

export function Tabs({ items, value, onChange, agentColor, label, className }: TabsProps): ReactNode {
  const list = useRef<HTMLDivElement>(null);
  const base = useId();

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
    if (!keys.includes(event.key) || items.length === 0) return;
    event.preventDefault();
    const current = Math.max(
      0,
      items.findIndex((item) => item.id === value),
    );
    let next = current;
    if (event.key === "ArrowRight") next = (current + 1) % items.length;
    if (event.key === "ArrowLeft") next = (current - 1 + items.length) % items.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = items.length - 1;
    const item = items[next];
    if (item === undefined) return;
    onChange(item.id);
    list.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  }

  return (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      className={cx("ui-tabs", className)}
      style={
        agentColor === undefined
          ? undefined
          : ({
              "--ui-tab-bg": `var(--agent-${agentColor}-bg)`,
              "--ui-tab-ink": `var(--agent-${agentColor}-ink)`,
            } as CSSProperties)
      }
      onKeyDown={onKeyDown}
    >
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`${base}-${item.id}`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className={cx("ui-tabs__tab", selected && "ui-tabs__tab--active")}
            onClick={() => {
              onChange(item.id);
            }}
          >
            {item.icon !== undefined && <Icon name={item.icon} size={18} />}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
