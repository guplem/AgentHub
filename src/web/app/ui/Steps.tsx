import {
  createContext,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useT } from "../i18n/index.ts";
import { Card } from "./Card.tsx";
import { cx } from "./cx.ts";
import { Icon } from "./Icon.tsx";
import { messages } from "./messages.ts";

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

// A screen that shows one step at a time, such as the setup, gives this to the pieces inside it. They
// then tell their place instead of drawing it, their title is the title of the screen, and they stand
// on the page with no card around them.
export interface StepsHostApi {
  readonly tell: (place: StepPlace | null) => void;
  // What the person sees in a long wait, and the place for it: below the step and its buttons.
  readonly meanwhile: { readonly show: ReactNode; readonly place: HTMLElement | null };
}
export const StepsHost = createContext<StepsHostApi | null>(null);

export function Steps({ current, total, title, className }: StepsProps): ReactNode {
  const t = useT(messages);
  const tell = useContext(StepsHost)?.tell ?? null;
  useLayoutEffect(() => {
    if (tell === null) return;
    tell({ current, total });
    return (): void => {
      tell(null);
    };
  }, [tell, current, total]);
  if (tell !== null) return title === undefined ? null : <StepTitle>{title}</StepTitle>;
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

export interface StepTitleProps extends Omit<ComponentPropsWithRef<"h2">, "className"> {
  readonly children: string;
}

// The question or the title of one step: a heading of its card, or the large title of the screen that
// hosts the steps. There, a new step that took the pressed button away gets the focus.
export function StepTitle({ children, ref, ...rest }: StepTitleProps): ReactNode {
  const hosted = useContext(StepsHost) !== null;
  const own = useRef<HTMLHeadingElement>(null);
  useImperativeHandle<HTMLHeadingElement | null, HTMLHeadingElement | null>(ref, () => own.current);
  useEffect(() => {
    if (!hosted) return;
    if (document.activeElement === null || document.activeElement === document.body)
      own.current?.focus({ preventScroll: true });
    scrollTo({ top: 0 });
  }, [hosted, children]);
  if (hosted)
    return (
      <h1 {...rest} ref={own} tabIndex={-1} className="ui-step-title">
        {children}
      </h1>
    );
  return (
    <h2 {...rest} ref={own} className="page__heading">
      {children}
    </h2>
  );
}

// The content of one step: a card on a page, and nothing around it in a screen that hosts the steps.
export function StepCard({ children }: { readonly children: ReactNode }): ReactNode {
  return useContext(StepsHost) === null ? <Card>{children}</Card> : <div>{children}</div>;
}

// How long a wait lasts before it needs company.
const longWaitMs = 3_000;

// Put it in a step that waits: after some seconds, the screen that hosts the steps shows what the person
// can look at meanwhile. Its room is there from the start, so no button moves. Shows nothing elsewhere.
export function Meanwhile(): ReactNode {
  const meanwhile = useContext(StepsHost)?.meanwhile;
  const [long, setLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setLong(true);
    }, longWaitMs);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  const place = meanwhile?.place ?? null;
  if (place === null) return null;
  return createPortal(
    <div className="ui-meanwhile" data-long={long}>
      {long && meanwhile?.show}
    </div>,
    place,
  );
}
