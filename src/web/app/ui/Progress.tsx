import { createContext, useContext, useLayoutEffect, type CSSProperties, type ReactNode } from "react";
import { useT } from "../i18n/index.ts";
import { cx } from "./cx.ts";
import { Icon } from "./Icon.tsx";
import { messages } from "./messages.ts";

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

export interface StepsProps {
  // The number of the current step, from 1.
  readonly current: number;
  readonly total: number;
  // The name of the current step, shown next to "Step 2 of 5".
  readonly title?: string;
  readonly className?: string;
}

export interface StepPlace {
  readonly current: number;
  readonly total: number;
}

// A screen that shows the progress itself, such as the setup, gives a function here. The steps
// inside it then tell their place instead of drawing it, so the person sees one progress.
export const StepsHost = createContext<((place: StepPlace | null) => void) | null>(null);

export function Steps({ current, total, title, className }: StepsProps): ReactNode {
  const t = useT(messages);
  const tell = useContext(StepsHost);
  useLayoutEffect(() => {
    if (tell === null) return;
    tell({ current, total });
    return (): void => {
      tell(null);
    };
  }, [tell, current, total]);
  if (tell !== null) return title === undefined ? null : <p className="ui-steps__title">{title}</p>;
  const dots = Array.from({ length: total }, (_, index) => index + 1);
  return (
    <div className={cx("ui-steps", className)} style={{ "--ui-steps-total": total } as CSSProperties}>
      <ol className="ui-steps__dots" aria-hidden="true">
        {dots.map((number) => (
          <li
            // A number that becomes a check mark is a new element, so the mark does not start in the
            // colour of the number.
            key={`${String(number)}-${String(number < current)}`}
            className={cx(
              "ui-steps__dot",
              number < current && "ui-steps__dot--done",
              number === current && "ui-steps__dot--current",
            )}
          >
            {number < current ? <Icon name="check" size={16} /> : number}
          </li>
        ))}
      </ol>
      <p className="ui-steps__label" aria-current="step">
        <span className="ui-steps__count">{t("step", { current, total })}</span>
        {title !== undefined && <span className="ui-steps__title">{title}</span>}
      </p>
    </div>
  );
}
