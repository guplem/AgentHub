import type { ReactNode } from "react";
import type { Profile } from "../../../shared/profiles.ts";
import { Icon } from "../../app/ui/index.ts";

// A person: the first letter of the name on the colour of the profile.
export function ProfileAvatar({
  profile,
  size = 36,
}: {
  readonly profile: Pick<Profile, "name" | "color">;
  readonly size?: number;
}): ReactNode {
  const style = {
    "--ui-avatar-size": `${String(size)}px`,
    "--ui-agent-bg": `var(--agent-${profile.color}-bg)`,
    "--ui-agent-ink": `var(--agent-${profile.color}-ink)`,
    fontSize: `${String(size * 0.45)}px`,
  };
  const letter = /^./u.exec(profile.name ?? "")?.[0]?.toLocaleUpperCase();
  return (
    <span className="ui-avatar profile-avatar" style={style} aria-hidden="true">
      {letter ?? <Icon name="user" />}
    </span>
  );
}
