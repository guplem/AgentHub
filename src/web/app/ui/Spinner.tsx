import type { ReactNode } from "react";
import { useT } from "../i18n/index.ts";
import { messages } from "./messages.ts";

export interface SpinnerProps {
  readonly size?: number;
  readonly className?: string;
  // Hide it from screen readers when a parent already says that it is busy.
  readonly decorative?: boolean;
}

export function Spinner({ size = 20, className, decorative = false }: SpinnerProps): ReactNode {
  const t = useT(messages);
  return (
    <span
      className={className === undefined ? "ui-spinner" : `ui-spinner ${className}`}
      style={{ width: size, height: size }}
      {...(decorative ? { "aria-hidden": true } : { role: "status", "aria-label": t("loading") })}
    />
  );
}
