import type { ReactNode } from "react";
import { cx } from "./cx.ts";
import { Icon } from "./Icon.tsx";

export interface DisclosureProps {
  // The line that opens and closes the rest.
  readonly label: string;
  readonly children: ReactNode;
  readonly className?: string;
}

// One quiet line that hides what most people do not need.
export function Disclosure({ label, children, className }: DisclosureProps): ReactNode {
  return (
    <details className={cx("ui-disclosure", className)}>
      <summary className="ui-disclosure__line">
        <Icon name="chevron-right" size={18} />
        <span>{label}</span>
      </summary>
      <div className="ui-disclosure__body">{children}</div>
    </details>
  );
}
