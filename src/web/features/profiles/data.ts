import { z } from "zod";
import {
  Profile,
  ProfileAccess,
  ProfileProblem,
  profilesChanged,
  ProfilesView,
  type CreateProfileBody,
} from "../../../shared/profiles.ts";
import { api, ApiRequestError, useApi, type Loaded } from "../../app/api.ts";
import { useEvent } from "../../app/events.tsx";

const Done = z.object({});

export function useProfiles(): Loaded<ProfilesView> {
  const loaded = useApi("/api/profiles", ProfilesView);
  useEvent(profilesChanged, loaded.reload);
  return loaded;
}

export const profileActions = {
  access: (): Promise<ProfileAccess> => api.get("/api/profiles/access", ProfileAccess),
  create: (body: CreateProfileBody): Promise<Profile> => api.post("/api/profiles", body, Profile),
  rename: (name: string): Promise<Profile> => api.patch("/api/profiles/current", { name }, Profile),
  setPassword: (password: string | null): Promise<object> =>
    api.put("/api/profiles/current/password", { password }, Done),
  unlock: (password: string): Promise<object> => api.post("/api/profiles/unlock", { password }, Done),
  lock: (): Promise<object> => api.post("/api/profiles/lock", {}, Done),
  remove: (): Promise<Profile> => api.delete("/api/profiles/current", Profile),
  move: (id: string): Promise<Profile> =>
    api.post(`/api/profiles/${encodeURIComponent(id)}/address`, {}, Profile),
};

// Why the server said no, or "failed".
export function problemOf(error: unknown): ProfileProblem | "failed" {
  const parsed = error instanceof ApiRequestError ? ProfileProblem.safeParse(error.message) : null;
  return parsed?.success === true ? parsed.data : "failed";
}
