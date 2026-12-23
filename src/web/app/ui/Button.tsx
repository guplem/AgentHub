import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import type { AgentColor } from "../../../shared/agent-colors.ts";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";
import { Spinner } from "./Spinner.tsx";
import { usePress } from "./use-press.ts";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "md" | "sm";

interface ButtonBase extends Omit<ComponentPropsWithRef<"button">, "children" | "aria-label" | "onClick"> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly icon?: IconName;
  // Work that this button started in another way, such as a form. A promise from `onClick` shows by itself.
  readonly busy?: boolean;
  readonly onClick?: ((event: MouseEvent<HTMLButtonElement>) => unknown) | undefined;
  readonly agentColor?: AgentColor;
}

interface TextButton extends ButtonBase {
  readonly iconOnly?: false;
  readonly label?: never;
  readonly children: ReactNode;
}

interface RoundButton extends ButtonBase {
  readonly iconOnly: true;
  readonly icon: IconName;
  // Names the button for a screen reader, because it shows no text.
  readonly label: string;
  readonly children?: never;
}

export type ButtonProps = TextButton | RoundButton;

export function Button(props: ButtonProps): ReactNode {
  const {
    variant = "secondary",
    size = "md",
    icon,
    busy = false,
    agentColor,
    disabled,
    className,
    style,
    iconOnly = false,
    label,
    children,
    onClick,
    ...native
  } = props;
  const [working, press] = usePress();
  const shown = busy || working;
  const colorStyle =
    agentColor === undefined
      ? style
      : ({ "--ui-button-ink": `var(--agent-${agentColor}-ink)`, ...style } as CSSProperties);
  return (
    <button
      type="button"
      {...native}
      className={cx(
        "ui-button",
        `ui-button--${variant}`,
        `ui-button--${size}`,
        iconOnly && "ui-button--icon-only",
        agentColor !== undefined && "ui-button--agent",
        className,
      )}
      style={colorStyle}
      disabled={disabled === true}
      // A button that works keeps the focus, so it is not disabled: it only takes no press, and sends no form.
      aria-busy={shown || undefined}
      aria-disabled={shown || undefined}
      onClick={(event) => {
        if (busy) event.preventDefault();
        else if (onClick !== undefined) press(() => onClick(event));
      }}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
    >
      {shown ? (
        <Spinner size={18} />
      ) : (
        icon !== undefined && <Icon name={icon} size={size === "sm" ? 18 : 20} />
      )}
      {!iconOnly && <span className="ui-button__text">{children}</span>}
    </button>
  );
}
