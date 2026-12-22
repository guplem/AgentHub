import type { CSSProperties, ReactNode } from "react";
import type { AgentColor } from "../../../shared/agent-colors.ts";
import { useT } from "../i18n/index.ts";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";
import { messages } from "./messages.ts";

export type AvatarSize = 32 | 44 | 64;

export interface AgentAvatarProps {
  readonly color: AgentColor;
  readonly icon: IconName;
  // Without it, the place decides with `--ui-avatar-size` (44 px).
  readonly size?: AvatarSize;
  readonly className?: string;
}

export function AgentAvatar({ color, icon, size, className }: AgentAvatarProps): ReactNode {
  const style = {
    ...(size === undefined ? {} : { "--ui-avatar-size": `${String(size)}px` }),
    "--ui-agent-bg": `var(--agent-${color}-bg)`,
    "--ui-agent-ink": `var(--agent-${color}-ink)`,
  };
  return (
    <span className={cx("ui-avatar", className)} style={style as CSSProperties}>
      <Icon name={icon} />
    </span>
  );
}

export interface AgentTileProps {
  readonly name: string;
  readonly color: AgentColor;
  readonly icon: IconName;
  // The line under the name, such as "Today, 8:10". It is data, so the caller words it.
  readonly status: string;
  // Shows a small pulsing dot next to the status.
  readonly working?: boolean;
  // Shows a dot in the agent's colour; the status line should tell how many are new.
  readonly unread?: boolean;
  // Without it, the tile only shows an agent, such as an example.
  readonly onClick?: () => void;
  readonly className?: string;
}

export function AgentTile({
  name,
  color,
  icon,
  status,
  working = false,
  unread = false,
  onClick,
  className,
}: AgentTileProps): ReactNode {
  const t = useT(messages);
  const style = {
    "--ui-agent-bg": `var(--agent-${color}-bg)`,
    "--ui-agent-ink": `var(--agent-${color}-ink)`,
  };
  const look = {
    className: cx("ui-agent-tile", unread && "ui-agent-tile--unread", className),
    style: style as CSSProperties,
  };
  const inside = (
    <>
      <span className="ui-agent-tile__top">
        <AgentAvatar color={color} icon={icon} />
        {unread && <span className="ui-agent-tile__unread" role="img" aria-label={t("unread")} />}
      </span>
      <span className="ui-agent-tile__name" title={name}>
        {name}
      </span>
      <span className="ui-agent-tile__status">
        {working && <span className="ui-agent-tile__pulse" role="img" aria-label={t("working")} />}
        <span>{status}</span>
      </span>
    </>
  );
  if (onClick === undefined) return <div {...look}>{inside}</div>;
  return (
    <button type="button" {...look} onClick={onClick}>
      {inside}
    </button>
  );
}

export interface NewAgentTileProps {
  readonly label: string;
  // The icon above the label. A plus by default.
  readonly icon?: IconName;
  readonly onClick?: () => void;
  readonly className?: string;
}

export function NewAgentTile({ label, icon = "plus", onClick, className }: NewAgentTileProps): ReactNode {
  return (
    <button
      type="button"
      className={cx("ui-agent-tile", "ui-agent-tile--new", className)}
      {...(onClick === undefined ? {} : { onClick })}
    >
      <Icon name={icon} size={28} />
      <span className="ui-agent-tile__name">{label}</span>
    </button>
  );
}
