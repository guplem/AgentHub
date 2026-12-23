import type { Ping } from "../../../shared/system.ts";
import { get } from "../../http/router.ts";
import type { ServerFeature } from "../../services.ts";

export const feature: ServerFeature = {
  name: "system",
  shared: true,
  routes: (services) => [
    get("/api/system/ping", (): Ping => ({
      app: "agenthub",
      version: services.build.version,
      fakeEngine: services.engines.fake,
    })),
  ],
};
