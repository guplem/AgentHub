import type { ComponentPropsWithRef, ReactNode } from "react";
import { cx } from "./cx.ts";

interface DivCard extends ComponentPropsWithRef<"div"> {
  readonly as?: "div";
}

interface ButtonCard extends ComponentPropsWithRef<"button"> {
  readonly as: "button";
}

export type CardProps = DivCard | ButtonCard;

export function Card(props: CardProps): ReactNode {
  if (props.as === "button") {
    const { as: _as, className, ...rest } = props;
    return <button type="button" {...rest} className={cx("ui-card", "ui-card--interactive", className)} />;
  }
  const { as: _as, className, ...rest } = props;
  return <div {...rest} className={cx("ui-card", className)} />;
}
