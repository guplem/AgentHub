import type { ReactNode } from "react";
import { cx } from "./cx.ts";

export interface ProgressProps {
  // From 0 to 1. Leave it out for a bar that moves without an end.
  readonly value?: number;
  // Says what the bar measures, for a screen reader.
  readonly label: string;
  readonly className?: string;
}

export function Progress({ value, label, className }: ProgressProps): ReactNode {
  const percent = value === undefined ? undefined : Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cx("ui-progress", percent === undefined && "ui-progress--indeterminate", className)}
    >
      <span
        className="ui-progress__bar"
        style={percent === undefined ? undefined : { width: `${percent}%` }}
      />
    </div>
  );
}
