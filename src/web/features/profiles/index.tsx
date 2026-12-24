import { useEffect, type ReactNode } from "react";
import type { WebFeature } from "../../app/feature.ts";
import { useProfiles } from "./data.ts";
import { ProfileChip, ProfileGate } from "./Door.tsx";
import { ProfilesPage } from "./ProfilesPage.tsx";
import { profilesPath } from "./Row.tsx";
import "./profiles.css";

export { OwnNote, ProfilesRow, SharedNote } from "./Row.tsx";

// While several people share this Agent Hub, the tab and the icon that a phone puts on its home screen
// carry the name of the person.
function Named(): ReactNode {
  const { data } = useProfiles();
  const name = data?.several === true ? data.current.name : null;
  useEffect(() => {
    if (name === null) return;
    const title = document.title;
    const meta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    const before = meta?.getAttribute("content") ?? "";
    document.title = `${name} · ${title}`;
    meta?.setAttribute("content", `${before} · ${name}`);
    return () => {
      document.title = title;
      meta?.setAttribute("content", before);
    };
  }, [name]);
  return null;
}

// In the bar above every page, on the computer itself.
function Side(): ReactNode {
  const { data } = useProfiles();
  return data === undefined || !data.several || data.others === null ? null : <ProfileChip view={data} />;
}

// Several people, one Agent Hub: a profile for each one, with an address and maybe a password of its own.
export const feature: WebFeature = {
  id: "profiles",
  path: profilesPath,
  Page: ProfilesPage,
  Gate: ProfileGate,
  Overlay: Named,
  Side,
};
