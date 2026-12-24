import type { ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { Row } from "../../app/ui/index.ts";
import { ProfileAvatar } from "./Avatar.tsx";
import { useProfiles } from "./data.ts";
import { messages } from "./messages.ts";

export const profilesPath = "/settings/profiles";

// The line of the settings: whose Agent Hub this is. Another device of a person who is alone here has
// nothing to do with it.
export function ProfilesRow(): ReactNode {
  const t = useT(messages);
  const { data, error } = useProfiles();
  if (data?.others === null && !data.several) return null;
  const named = data?.several === true;
  return (
    <Row
      area="profiles"
      to={profilesPath}
      icon={named ? { picture: <ProfileAvatar profile={data.current} /> } : "users"}
      title={t("title")}
      about={t("rowAbout")}
      note={data === undefined ? null : named ? (data.current.name ?? "") : t("rowAlone")}
      failed={error !== null}
    />
  );
}

// Says that a page of the settings counts for everybody. Nothing for a person who is alone here.
export function SharedNote(): ReactNode {
  const t = useT(messages);
  const { data } = useProfiles();
  return data?.several === true ? <p className="page__note">{t("shared")}</p> : null;
}

// Says whose devices these are.
export function OwnNote(): ReactNode {
  const t = useT(messages);
  const { data } = useProfiles();
  return data?.several === true ? (
    <p className="page__note">{t("ownDevices", { name: data.current.name ?? "" })}</p>
  ) : null;
}
