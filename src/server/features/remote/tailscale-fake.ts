import type { TailscaleClient, TailscaleState } from "./tailscale.ts";

// A scripted Tailscale for the demo, the tests and the captures (`AGENTHUB_TAILSCALE=fake`). It
// starts at "not installed", and each `advance` moves it one step, as the person would.
// `refused` and `refused_account` are off the path: Tailscale runs, but refuses to publish, as for a
// Linux user who is not its operator, or for a second account of a Windows computer.
export const fakeStages = [
  "missing",
  "stopped",
  "needs_login",
  "no_https",
  "ready",
  "refused",
  "refused_account",
] as const;
export type FakeStage = (typeof fakeStages)[number];

export const fakeHost = "home-pc.tail1234.ts.net";
export const fakeAccount = "person@example.com";

export interface FakeTailscale extends TailscaleClient {
  stage(): FakeStage;
  advance(): void;
  set(stage: FakeStage): void;
}

export function fakeTailscale(start: FakeStage = "missing"): FakeTailscale {
  let stage: FakeStage = start;
  const state = (): TailscaleState => {
    switch (stage) {
      case "missing":
        return { kind: "missing" };
      case "stopped":
        return { kind: "stopped", detail: "Tailscale is turned off." };
      case "needs_login":
        return { kind: "needs_login", loginUrl: "https://login.tailscale.com/a/example" };
      case "no_https":
      case "ready":
      case "refused":
      case "refused_account":
        return {
          kind: "running",
          facts: { hostName: fakeHost, ownerLogin: fakeAccount, httpsEnabled: stage !== "no_https" },
        };
    }
  };
  return {
    stage: () => stage,
    advance: () => {
      stage = fakeStages[Math.min(fakeStages.indexOf(stage) + 1, fakeStages.indexOf("ready"))] ?? stage;
    },
    set: (next) => {
      stage = next;
    },
    read: () => Promise.resolve(state()),
    serve: () =>
      Promise.resolve(
        stage === "refused" || stage === "refused_account"
          ? {
              ok: false,
              link: null,
              problem: "Access denied: serve config denied",
              hint: stage === "refused" ? ("operator" as const) : ("account" as const),
            }
          : { ok: stage === "ready", link: null, problem: null, hint: null },
      ),
    unserve: () => Promise.resolve(),
    signIn: () =>
      Promise.resolve({ link: "https://login.tailscale.com/a/example", problem: null, hint: null }),
  };
}
