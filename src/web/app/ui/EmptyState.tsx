import type { ReactNode } from "react";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";

export interface EmptyStateProps {
  readonly icon: IconName;
  readonly title: string;
  readonly text?: string;
  readonly actions?: ReactNode;
  readonly className?: string;
}

export function EmptyState({ icon, title, text, actions, className }: EmptyStateProps): ReactNode {
  return (
    <div className={cx("ui-empty", className)}>
      <span className="ui-empty__icon">
        <Icon name={icon} size={40} />
      </span>
      <h2 className="ui-empty__title">{title}</h2>
      {text !== undefined && <p className="ui-empty__text">{text}</p>}
      {actions !== undefined && <div className="ui-empty__actions">{actions}</div>}
    </div>
  );
}
