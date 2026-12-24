import { describe, expect, test } from "bun:test";
import { Updater, type UpdateChannel } from "../../../../../src/server/features/updates/updater.ts";
import type { UpdatesStatus } from "../../../../../src/shared/updates.ts";

const hourMs = 60 * 60_000;

interface Harness {
  readonly updater: Updater;
  readonly calls: string[];
  readonly logs: string[];
  state: {
    idle: boolean;
    supervised: boolean;
    auto: boolean;
    now: Date;
    found: { version: string; newer: boolean } | Error;
    installError: Error | null;
  };
  advanceHours(hours: number): void;
}

function harness(unavailable: UpdatesStatus["unavailable"] = null, channelOverride?: UpdateChannel): Harness {
  const calls: string[] = [];
  const logs: string[] = [];
  const state: Harness["state"] = {
    idle: true,
    supervised: true,
    auto: true,
    now: new Date("2026-10-17T10:00:00Z"),
    found: { version: "2.0.0", newer: true },
    installError: null,
  };
  const channel: UpdateChannel = channelOverride ?? {
    check: () => {
      calls.push("check");
      return state.found instanceof Error ? Promise.reject(state.found) : Promise.resolve(state.found);
    },
    install: () => {
      calls.push("install");
      return state.installError === null ? Promise.resolve() : Promise.reject(state.installError);
    },
  };
  const updater = new Updater({
    current: "1.0.0",
    unavailable,
    channel,
    auto: () => Promise.resolve(state.auto),
    isIdle: () => state.idle,
    supervised: () => state.supervised,
    restart: () => calls.push("restart"),
    now: () => state.now,
    log: (message) => logs.push(message),
  });
  return {
    updater,
    calls,
    logs,
    state,
    advanceHours: (hours) => {
      state.now = new Date(state.now.getTime() + hours * hourMs);
    },
  };
}

const upToDate = { version: "1.0.0", newer: false };

describe("Updater unavailable", () => {
  for (const reason of ["development", "no_key"] as const) {
    test(`${reason}: tick and updateNow do nothing, and the status says why`, async () => {
      const run = harness(reason);
      await run.updater.tick();
      expect((await run.updater.updateNow()).phase).toBe("idle");
      expect(run.calls).toEqual([]);
      expect(await run.updater.status()).toMatchObject({
        unavailable: reason,
        current: "1.0.0",
        latest: null,
      });
    });
  }
});

describe("Updater checks", () => {
  test("the tick checks at once, then not before 6 hours, then again after", async () => {
    const run = harness();
    run.state.found = upToDate;
    await run.updater.tick();
    expect(run.calls).toEqual(["check"]);
    run.advanceHours(5.9);
    await run.updater.tick();
    expect(run.calls).toEqual(["check"]);
    run.advanceHours(0.1);
    await run.updater.tick();
    expect(run.calls).toEqual(["check", "check"]);
  });

  test("with auto off, the tick never checks", async () => {
    const run = harness();
    run.state.auto = false;
    await run.updater.tick();
    run.advanceHours(100);
    await run.updater.tick();
    expect(run.calls).toEqual([]);
    expect((await run.updater.status()).auto).toBe(false);
  });

  test("after a failed check, the tick tries again in 1 hour, not 6", async () => {
    const run = harness();
    run.state.found = new Error("offline");
    await run.updater.tick();
    run.advanceHours(0.5);
    await run.updater.tick();
    expect(run.calls).toEqual(["check"]);
    run.advanceHours(0.5);
    await run.updater.tick();
    expect(run.calls).toEqual(["check", "check"]);
    // A good check goes back to the 6 hour gap.
    run.state.found = upToDate;
    run.advanceHours(1);
    await run.updater.tick();
    run.advanceHours(1);
    await run.updater.tick();
    expect(run.calls).toEqual(["check", "check", "check"]);
  });

  test("no newer version: nothing installs, and the status names the version found", async () => {
    const run = harness();
    run.state.found = { version: "1.0.0", newer: false };
    const status = await run.updater.updateNow();
    expect(run.calls).toEqual(["check"]);
    expect(status).toMatchObject({
      phase: "idle",
      latest: "1.0.0",
      lastCheckAt: "2026-10-17T10:00:00.000Z",
      failingSince: null,
    });
  });
});

describe("Updater install and restart", () => {
  test("a newer version installs at once when idle, then restarts when supervised", async () => {
    const run = harness();
    const status = await run.updater.updateNow();
    expect(run.calls).toEqual(["check", "install", "restart"]);
    expect(status).toMatchObject({ phase: "restarting", latest: "2.0.0" });
    expect(run.logs).toHaveLength(1);
  });

  test("when busy, it waits, and a later idle tick installs", async () => {
    const run = harness();
    run.state.idle = false;
    expect((await run.updater.updateNow()).phase).toBe("waiting");
    await run.updater.tick();
    expect(run.calls).toEqual(["check"]);
    expect((await run.updater.status()).phase).toBe("waiting");
    run.state.idle = true;
    await run.updater.tick();
    expect(run.calls).toEqual(["check", "install", "restart"]);
    expect((await run.updater.status()).phase).toBe("restarting");
  });

  test("the restart waits until idle again when an agent starts during the install", async () => {
    let busyNow = (): void => undefined;
    const run = harness(null, {
      check: () => Promise.resolve({ version: "2.0.0", newer: true }),
      install: () => {
        // An agent starts while the new version installs.
        busyNow();
        return Promise.resolve();
      },
    });
    busyNow = () => {
      run.state.idle = false;
    };
    expect((await run.updater.updateNow()).phase).toBe("restarting");
    expect(run.calls).toEqual([]);
    await run.updater.tick();
    expect(run.calls).toEqual([]);
    run.state.idle = true;
    await run.updater.tick();
    expect(run.calls).toEqual(["restart"]);
  });

  test("not supervised: the phase is restart_needed, and restart is never called", async () => {
    const run = harness();
    run.state.supervised = false;
    expect((await run.updater.updateNow()).phase).toBe("restart_needed");
    await run.updater.tick();
    run.advanceHours(24);
    await run.updater.tick();
    expect(run.calls).not.toContain("restart");
  });
});

describe("Updater failures", () => {
  test("a failed install goes back to idle and sets failingSince, and a later success clears it", async () => {
    const run = harness();
    run.state.installError = new Error("disk full");
    expect(await run.updater.updateNow()).toMatchObject({
      phase: "idle",
      failingSince: "2026-10-17T10:00:00.000Z",
    });
    expect(run.calls).toEqual(["check", "install"]);
    expect(run.logs[0]).toContain("disk full");
    run.state.installError = null;
    run.advanceHours(1);
    expect(await run.updater.updateNow()).toMatchObject({ phase: "restarting", failingSince: null });
  });

  test("failingSince keeps the first failure time across several failures", async () => {
    const run = harness();
    run.state.found = new Error("offline");
    expect((await run.updater.updateNow()).failingSince).toBe("2026-10-17T10:00:00.000Z");
    run.advanceHours(1);
    expect((await run.updater.updateNow()).failingSince).toBe("2026-10-17T10:00:00.000Z");
    run.advanceHours(1);
    expect((await run.updater.updateNow()).failingSince).toBe("2026-10-17T10:00:00.000Z");
  });
});

describe("Updater overlap", () => {
  test("updateNow during a check returns the status and starts nothing second", async () => {
    const calls: string[] = [];
    let answer: () => void = () => undefined;
    const run = harness(null, {
      check: async () => {
        calls.push("check");
        await new Promise<void>((resolve) => (answer = resolve));
        return upToDate;
      },
      install: () => Promise.resolve(),
    });
    const first = run.updater.updateNow();
    expect((await run.updater.updateNow()).phase).toBe("checking");
    await run.updater.tick();
    answer();
    await first;
    expect(calls).toEqual(["check"]);
  });

  test("updateNow during an install returns the status and starts nothing second", async () => {
    const calls: string[] = [];
    let finish: () => void = () => undefined;
    const run = harness(null, {
      check: () => {
        calls.push("check");
        return Promise.resolve({ version: "2.0.0", newer: true });
      },
      install: async () => {
        calls.push("install");
        await new Promise<void>((resolve) => (finish = resolve));
      },
    });
    const first = run.updater.updateNow();
    for (let round = 0; round < 50 && !calls.includes("install"); round += 1) await Bun.sleep(1);
    expect((await run.updater.updateNow()).phase).toBe("installing");
    finish();
    expect((await first).phase).toBe("restarting");
    expect(calls).toEqual(["check", "install"]);
  });
});

test("installs that keep failing keep the date of the first failure, though each check works", async () => {
  let clock = Date.parse("2026-12-21T10:00:00.000Z");
  const updater = new Updater({
    current: "1.0.0",
    unavailable: null,
    channel: {
      check: () => Promise.resolve({ version: "1.0.1", newer: true }),
      install: () => Promise.reject(new Error("disk full")),
    },
    auto: () => Promise.resolve(true),
    isIdle: () => true,
    supervised: () => true,
    restart: () => undefined,
    now: () => new Date(clock),
    log: () => undefined,
  });
  await updater.updateNow();
  const first = (await updater.status()).failingSince;
  clock += 2 * 60 * 60_000;
  await updater.updateNow();
  expect((await updater.status()).failingSince).toBe(first);
});

interface Made {
  readonly updater: Updater;
  readonly installs: () => number;
  readonly restarts: () => number;
  readonly setAuto: (value: boolean) => void;
  readonly setIdle: (value: boolean) => void;
}

describe("after the review", () => {
  const make = (overrides: Partial<ConstructorParameters<typeof Updater>[0]> = {}): Made => {
    let installs = 0;
    let auto = true;
    let idle = false;
    let restarts = 0;
    const updater = new Updater({
      current: "1.0.0",
      unavailable: null,
      channel: {
        check: () => Promise.resolve({ version: "1.0.1", newer: true }),
        install: () => {
          installs += 1;
          return Promise.resolve();
        },
      },
      auto: () => Promise.resolve(auto),
      isIdle: () => idle,
      supervised: () => true,
      restart: () => {
        restarts += 1;
      },
      now: () => new Date("2026-12-21T10:00:00.000Z"),
      log: () => undefined,
      ...overrides,
    });
    return {
      updater,
      installs: () => installs,
      restarts: () => restarts,
      setAuto: (value) => {
        auto = value;
      },
      setIdle: (value) => {
        idle = value;
      },
    };
  };

  test("a waiting automatic update stops when the person turns updates off", async () => {
    const fake = make();
    await fake.updater.tick();
    expect((await fake.updater.status()).phase).toBe("waiting");
    fake.setAuto(false);
    fake.setIdle(true);
    await fake.updater.tick();
    expect(fake.installs()).toBe(0);
  });

  test("a look at a waiting update does not make it one that the person asked for", async () => {
    const fake = make();
    await fake.updater.tick();
    await fake.updater.checkNow(false);
    fake.setAuto(false);
    fake.setIdle(true);
    await fake.updater.tick();
    expect(fake.installs()).toBe(0);
  });

  test("an update the person asked for installs even with automatic updates off", async () => {
    const fake = make();
    fake.setAuto(false);
    await fake.updater.updateNow();
    fake.setIdle(true);
    await fake.updater.tick();
    expect(fake.installs()).toBe(1);
  });

  test("the restart is asked once, however many ticks come", async () => {
    const fake = make();
    fake.setIdle(true);
    await fake.updater.updateNow();
    await fake.updater.tick();
    await fake.updater.tick();
    expect(fake.restarts()).toBe(1);
  });

  test("after an install that needs a restart by hand, update now installs nothing again", async () => {
    const fake = make({ supervised: () => false });
    fake.setIdle(true);
    await fake.updater.updateNow();
    expect((await fake.updater.status()).phase).toBe("restart_needed");
    await fake.updater.updateNow();
    expect(fake.installs()).toBe(1);
  });
});

describe("Updater check by hand", () => {
  test("with automatic updates off, it finds a new version and does not install it", async () => {
    const run = harness();
    run.state.auto = false;
    await run.updater.checkNow();
    expect(run.calls).toEqual(["check"]);
    expect(await run.updater.status()).toMatchObject({ phase: "idle", latest: "2.0.0", available: true });
    await run.updater.tick();
    expect(run.calls).toEqual(["check"]);
    await run.updater.updateNow();
    expect(run.calls).toEqual(["check", "check", "install", "restart"]);
    expect((await run.updater.status()).available).toBe(false);
  });

  test("with automatic updates on, a new version installs as always", async () => {
    const run = harness();
    await run.updater.checkNow();
    expect(run.calls).toEqual(["check", "install", "restart"]);
  });

  test("a check that only looks leaves the install to the person, also with automatic updates on", async () => {
    const run = harness();
    await run.updater.checkNow(false);
    expect(run.calls).toEqual(["check"]);
    expect(await run.updater.status()).toMatchObject({ phase: "idle", latest: "2.0.0", available: true });
    await run.updater.updateNow();
    expect(run.calls).toEqual(["check", "check", "install", "restart"]);
  });

  test("with nothing new, no version is available", async () => {
    const run = harness();
    run.state.found = upToDate;
    await run.updater.checkNow();
    expect(await run.updater.status()).toMatchObject({ latest: "1.0.0", available: false });
  });

  test("with automatic updates off, a good check ends an earlier failure to check", async () => {
    const run = harness();
    run.state.auto = false;
    run.state.found = new Error("offline");
    await run.updater.checkNow();
    expect(await run.updater.status()).toMatchObject({ failedAt: "check" });
    run.state.found = { version: "2.0.0", newer: true };
    await run.updater.checkNow();
    expect(await run.updater.status()).toMatchObject({ available: true, failingSince: null, failedAt: null });
  });

  test("an install that fails says so, and a check alone does not take that back", async () => {
    const run = harness();
    run.state.auto = false;
    run.state.installError = new Error("disk full");
    await run.updater.updateNow();
    expect(await run.updater.status()).toMatchObject({ available: true, failedAt: "install" });
    await run.updater.checkNow();
    expect((await run.updater.status()).failedAt).toBe("install");
  });
});
