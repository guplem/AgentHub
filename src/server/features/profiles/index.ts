// The profiles of the people who share this Agent Hub: the list, and the password that closes one on the
// computer. A paired device never needs the password, because the person allowed it from the inside.
import { z } from "zod";
import {
  CreateProfileBody,
  mainProfile,
  PasswordBody,
  profileLockedCode,
  profilesChanged,
  RenameProfileBody,
  UnlockBody,
  type Profile,
  type ProfileAccess,
  type ProfilesView,
} from "../../../shared/profiles.ts";
import type { AccessCheck } from "../../http/access.ts";
import { del, get, HttpError, json, patch, post, put } from "../../http/router.ts";
import type { ServerFeature, Services } from "../../services.ts";
import { isLocalRequest, readCookie } from "../remote/index.ts";
import { Sessions } from "./sessions.ts";

// What the page needs to show the lock, and what the tray and the command line ask.
const openRoutes: readonly RegExp[] = [
  /^GET \/api\/profiles\/access$/,
  /^POST \/api\/profiles\/unlock$/,
  /^POST \/api\/profiles\/[^/]+\/address$/,
  /^GET \/api\/system\/ping$/,
  /^GET \/api\/desktop\/status$/,
  /^POST \/api\/desktop\/(quit|restart)$/,
  /^GET \/api\/updates\/status$/,
  /^POST \/api\/updates\/now$/,
];

const running = new WeakMap<Services, { readonly sessions: Sessions; readonly undo: () => void }>();

function sessionsOf(services: Services): Sessions {
  const found = running.get(services);
  if (found === undefined) throw new Error("The profiles feature has not started.");
  return found.sessions;
}

// A browser shares its cookies between the ports of one name, so the cookie names the profile.
const cookieOf = (services: Services): string => `agenthub_open_${services.profile.id}`;

// It ends with the browser.
const cookieHeader = (services: Services, token: string): string =>
  `${cookieOf(services)}=${token}; Path=/; HttpOnly; SameSite=Strict${token === "" ? "; Max-Age=0" : ""}`;

async function isLocked(services: Services, request: Request): Promise<boolean> {
  if (!isLocalRequest(request)) return false;
  if ((await services.profiles.passwordOf(services.profile.id)) === null) return false;
  return !sessionsOf(services).has(readCookie(request, cookieOf(services)));
}

function lockCheck(services: Services): AccessCheck {
  return async (request) => {
    if (!isLocalRequest(request)) return { allowed: true };
    const sessions = sessionsOf(services);
    const token = readCookie(request, cookieOf(services));
    sessions.closed = (await services.profiles.passwordOf(services.profile.id)) !== null;
    // Also a page that was open before there was a password.
    const revoked = (): boolean => sessions.closed && !sessions.has(token);
    if (!revoked()) return { allowed: true, revoked };
    const asked = `${request.method} ${new URL(request.url).pathname}`;
    if (openRoutes.some((route) => route.test(asked))) return { allowed: true };
    return {
      allowed: false,
      response: json({ error: "This profile has a password.", code: profileLockedCode }, 401),
    };
  };
}

function requireThisComputer(request: Request): void {
  if (!isLocalRequest(request)) throw new HttpError(403, "only-on-computer");
}

async function viewFor(services: Services, request: Request): Promise<ProfilesView> {
  const all = await services.profiles.list();
  const current = all.find((profile) => profile.id === services.profile.id);
  // Its own server answers a last moment after the person removed it.
  if (current === undefined) throw new HttpError(404, "not-found");
  return {
    current,
    others: isLocalRequest(request) ? all.filter((profile) => profile !== current) : null,
    several: all.length > 1,
  };
}

const hashOf = (password: string): Promise<string> => Bun.password.hash(password);

export const feature: ServerFeature = {
  name: "profiles",
  start: (services) => {
    running.set(services, {
      sessions: new Sessions(() => services.now().getTime()),
      undo: services.checkAccess(lockCheck(services)),
    });
  },
  stop: (services) => {
    running.get(services)?.undo();
    running.delete(services);
  },
  routes: (services) => {
    const { profiles } = services;
    const { id } = services.profile;
    const opened = (value: unknown): Response =>
      Response.json(value, {
        headers: { "set-cookie": cookieHeader(services, sessionsOf(services).open()) },
      });
    // The socket of a page looks at its access before each event, so an event closes the pages at once.
    const tellPages = (): void => {
      services.bus.publish(profilesChanged, {});
    };
    const closePages = async (): Promise<void> => {
      sessionsOf(services).clear();
      sessionsOf(services).closed = (await profiles.passwordOf(id)) !== null;
      tellPages();
    };
    return [
      get("/api/profiles/access", async ({ request }): Promise<ProfileAccess> => ({
        local: isLocalRequest(request),
        locked: await isLocked(services, request),
        view: await viewFor(services, request),
      })),
      get("/api/profiles", ({ request }): Promise<ProfilesView> => viewFor(services, request)),
      post("/api/profiles", CreateProfileBody, async ({ request, body }) => {
        requireThisComputer(request);
        const hash = body.password === undefined ? null : await hashOf(body.password);
        const created = await profiles.create(id, body, hash);
        if (hash === null) return created;
        await closePages();
        // The person who just chose the password does not have to type it.
        return opened(created);
      }),
      patch("/api/profiles/current", RenameProfileBody, ({ body }): Promise<Profile> =>
        profiles.rename(id, body.name),
      ),
      put("/api/profiles/current/password", PasswordBody, async ({ request, body }) => {
        await profiles.setPassword(id, body.password === null ? null : await hashOf(body.password));
        await closePages();
        return isLocalRequest(request) ? opened({}) : {};
      }),
      // Answers with the first profile, where the page goes next.
      del("/api/profiles/current", async ({ request }): Promise<Profile | undefined> => {
        requireThisComputer(request);
        await profiles.remove(id);
        return (await profiles.list()).find((profile) => profile.id === mainProfile);
      }),
      post("/api/profiles/unlock", UnlockBody, async ({ body }) => {
        const sessions = sessionsOf(services);
        if (sessions.mustWait()) throw new HttpError(429, "wait");
        sessions.tried();
        const hash = await profiles.passwordOf(id);
        if (hash !== null && !(await Bun.password.verify(body.password, hash)))
          throw new HttpError(422, "wrong-password");
        return opened({});
      }),
      post("/api/profiles/lock", z.unknown(), ({ request }) => {
        sessionsOf(services).close(readCookie(request, cookieOf(services)));
        tellPages();
        return Response.json({}, { headers: { "set-cookie": cookieHeader(services, "") } });
      }),
      post("/api/profiles/:id/address", z.unknown(), ({ request, params }): Promise<Profile> => {
        requireThisComputer(request);
        return profiles.moveAddress(params.id);
      }),
    ];
  },
};
