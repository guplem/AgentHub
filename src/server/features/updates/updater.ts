// Agent Hub's automatic updates, from Eva's updater (MIT): a check on a schedule, an install only
// when no agent is busy, and a restart only when no agent is busy, so an update never cuts a
// chat off. Every release installs by itself, breaking ones included, unless the person turned
// automatic updates off: these people will not manage updates.
import type { UpdatesStatus } from "../../../shared/updates.ts";

export interface UpdateChannel {
  // The newest version, after its signature matched.
  readonly check: () => Promise<{ readonly version: string; readonly newer: boolean }>;
  readonly install: () => Promise<void>;
}

export interface UpdaterOptions {
  readonly current: string;
  readonly unavailable: UpdatesStatus["unavailable"];
  readonly channel: UpdateChannel;
  readonly auto: () => Promise<boolean>;
  readonly isIdle: () => boolean;
  // True when a supervisor starts Agent Hub again after the restart.
  readonly supervised: () => boolean;
  readonly restart: () => void;
  readonly now: () => Date;
  readonly log: (message: string) => void;
}

const hourMs = 60 * 60_000;
// The checks: every 6 hours, and an hour after a failed one.
const checkEveryMs = 6 * hourMs;
const retryAfterMs = hourMs;

type Phase = UpdatesStatus["phase"];

export class Updater {
  private readonly options: UpdaterOptions;
  private phase: Phase = "idle";
  private latest: string | null = null;
  private lastCheckAt: Date | null = null;
  private failingSince: Date | null = null;
  // The failures in a row, for the growing wait.
  private failures = 0;
  private failedAt: UpdatesStatus["failedAt"] = null;
  private manual = false;
  private restartAsked = false;
  // True once a newer version waits for the agents to be idle.
  private pending = false;

  constructor(options: UpdaterOptions) {
    this.options = options;
  }

  async status(): Promise<UpdatesStatus> {
    return {
      current: this.options.current,
      unavailable: this.options.unavailable,
      auto: await this.options.auto(),
      phase: this.phase,
      latest: this.latest,
      available: this.pending,
      lastCheckAt: this.lastCheckAt?.toISOString() ?? null,
      failingSince: this.failingSince?.toISOString() ?? null,
      failedAt: this.failedAt,
    };
  }

  // Called once a minute: a due check, or a waiting install or restart once the agents are idle.
  async tick(): Promise<void> {
    if (this.options.unavailable !== null) return;
    if (this.phase === "restarting") {
      this.restartWhenIdle();
      return;
    }
    if (this.phase === "waiting") {
      // An update the person asked for installs anyway; an automatic one stops when they turn it off.
      if (!this.manual && !(await this.options.auto())) {
        this.phase = "idle";
        return;
      }
      if (this.options.isIdle()) await this.install();
      return;
    }
    if (this.phase !== "idle" || !(await this.options.auto())) return;
    // After failures, the wait grows: 1, 2, 4 hours, then the usual 6. A blocked download must not
    // come back every hour for days.
    const gap =
      this.failures > 0 ? Math.min(checkEveryMs, retryAfterMs * 2 ** (this.failures - 1)) : checkEveryMs;
    const due = this.lastCheckAt === null || this.options.now().getTime() - this.lastCheckAt.getTime() >= gap;
    if (due) await this.updateNow(false);
  }

  // Starts `updateNow` and answers at once: a download can take minutes, longer than a page waits.
  async startUpdateNow(): Promise<UpdatesStatus> {
    void this.updateNow();
    return this.status();
  }

  // "Check for updates": looks now. A new version installs by itself only when the person left
  // automatic updates on; else the page offers it. `install: false` only looks, whatever the switch says.
  async checkNow(install = true): Promise<UpdatesStatus> {
    return this.updateNow(true, install && (await this.options.auto()));
  }

  async startCheckNow(install?: boolean): Promise<UpdatesStatus> {
    void this.checkNow(install);
    return this.status();
  }

  // Checks now, and installs a newer version as soon as no agent is busy. `manual` is true when the
  // person asked. After an install that waits for a restart by hand, nothing more happens.
  async updateNow(manual = true, install = true): Promise<UpdatesStatus> {
    // A click while an update waits for the agents makes it one the person asked for.
    if (manual && install && this.phase === "waiting") this.manual = true;
    if (this.options.unavailable !== null || this.phase !== "idle") return this.status();
    this.manual = manual;
    this.phase = "checking";
    try {
      const found = await this.options.channel.check();
      this.latest = found.version;
      this.pending = found.newer;
      // With a version to install, only the install proves that updates work again.
      // When none follows, a check that worked ends a failure to check.
      if (!found.newer || (!install && this.failedAt === "check")) this.succeeded();
    } catch (error) {
      this.failed("check", error);
    } finally {
      this.lastCheckAt = this.options.now();
      this.phase = "idle";
    }
    if (this.pending && install) {
      if (this.options.isIdle()) await this.install();
      else this.phase = "waiting";
    }
    return this.status();
  }

  private async install(): Promise<void> {
    this.phase = "installing";
    try {
      await this.options.channel.install();
      this.pending = false;
      this.succeeded();
      this.options.log(`Agent Hub ${this.latest ?? ""} is installed. It starts again when no agent is busy.`);
      // With no supervisor, nothing would start Agent Hub again: the person restarts it.
      this.phase = this.options.supervised() ? "restarting" : "restart_needed";
      this.restartWhenIdle();
    } catch (error) {
      this.failed("install", error);
      // The wait before the next try starts now, not at the check hours ago.
      this.lastCheckAt = this.options.now();
      this.phase = "idle";
    }
  }

  private restartWhenIdle(): void {
    if (this.phase !== "restarting" || this.restartAsked || !this.options.isIdle()) return;
    // Once: the process ends soon after, and a second request would change nothing.
    this.restartAsked = true;
    this.options.restart();
  }

  private succeeded(): void {
    this.failures = 0;
    this.failingSince = null;
    this.failedAt = null;
  }

  private failed(step: "check" | "install", error: unknown): void {
    this.failures += 1;
    this.failedAt = step;
    this.failingSince ??= this.options.now();
    this.options.log(`The update ${step} failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}
