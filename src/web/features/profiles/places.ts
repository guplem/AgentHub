import type { Profile, ProfilesView } from "../../../shared/profiles.ts";
import { profileActions } from "./data.ts";

// Asks who is there.
export const whoPath = "/who";
// Opens this profile, and asks for its password also when this browser typed it before.
export const enterPath = "/enter";

// Every profile has the same name in the address, and a port of its own.
export const addressOf = (
  profile: Pick<Profile, "port">,
  path: string,
  at: Pick<Location, "protocol" | "hostname"> = location,
): string => `${at.protocol}//${at.hostname}:${String(profile.port)}${path}`;

// What the page shows in place of the app, on the computer itself.
export type Door = "open" | "who" | "password";

export function doorOf(pathname: string, locked: boolean, view: ProfilesView): Door {
  if (pathname === whoPath && view.several) return "who";
  if (locked) return "password";
  // Someone comes in from the start: they may not be the person who typed the password before.
  return (pathname === enterPath || pathname === whoPath) && view.current.hasPassword ? "password" : "open";
}

// Leaves this profile. One with a password closes behind the person.
export async function leaveFor(current: Profile, address: string): Promise<void> {
  if (current.hasPassword) await profileActions.lock().catch(() => undefined);
  location.assign(address);
}
