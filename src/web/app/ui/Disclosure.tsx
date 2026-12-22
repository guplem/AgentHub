import { useState, type ReactNode } from "react";
import { cx } from "./cx.ts";
import { Icon } from "./Icon.tsx";

export interface DisclosureProps {
  // The line that opens and closes the rest.
  readonly label: string;
  readonly children: ReactNode;
  readonly className?: string;
  // Opens it, such as when something in it goes on. It never closes what the person opened.
  readonly open?: boolean;
}

// One quiet line that hides what most people do not need.
export function Disclosure({ label, children, className, open = false }: DisclosureProps): ReactNode {
  const [shown, setShown] = useState(open);
  const [asked, setAsked] = useState(open);
  if (asked !== open) {
    setAsked(open);
    if (open) setShown(true);
  }
  return (
    <details
      open={shown}
      onToggle={(event) => {
        if (event.target === event.currentTarget) setShown(event.currentTarget.open);
      }}
      className={cx("ui-disclosure", className)}
    >
      <summary className="ui-disclosure__line">
        <Icon name="chevron-right" size={18} />
        <span>{label}</span>
      </summary>
      <div className="ui-disclosure__body">{children}</div>
    </details>
  );
}
