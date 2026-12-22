import { z } from "zod";
import type { RemoteStatus } from "../../../shared/remote.ts";
import { get, HttpError, post, type Route } from "../../http/router.ts";
import { fakeStages, type FakeTailscale } from "./tailscale-fake.ts";
import type { RemoteWatcher } from "./watcher.ts";

const FakeBody = z.object({ stage: z.enum(fakeStages).optional() });

export function statusRoutes(
  of: () => { readonly watcher: RemoteWatcher; readonly fake: FakeTailscale | null },
): Route[] {
  return [
    get("/api/remote/status", (): RemoteStatus => of().watcher.status()),
    // The guided setup asks again after the person did a step.
    post("/api/remote/status/check", z.unknown(), (): Promise<RemoteStatus> => of().watcher.refresh()),
    post("/api/remote/sign-in", z.unknown(), (): Promise<RemoteStatus> => of().watcher.signIn()),
    // "I do not use other devices any more": no red mark until it works again.
    post("/api/remote/forget", z.unknown(), (): RemoteStatus => of().watcher.forget()),
    // Moves the scripted Tailscale on, for the demo, the browser tests and the captures.
    post("/api/remote/fake", FakeBody, async ({ body }): Promise<RemoteStatus> => {
      const fake = of().fake;
      if (fake === null) throw new HttpError(404, "Not found");
      if (body.stage === undefined) fake.advance();
      else fake.set(body.stage);
      const status = await of().watcher.refresh();
      // A demo that starts again never had remote access.
      return body.stage === "missing" ? of().watcher.forget() : status;
    }),
  ];
}
