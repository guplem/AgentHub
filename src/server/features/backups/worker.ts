// Works through the agents that wait for a copy in one place, one at a time. Each place has its own
// worker, so a slow or lost place never holds the others back.
import { inTime } from "../../platform/in-time.ts";
import type { Agent } from "../../../shared/agents.ts";
import type { AgentCopyProblem, PlaceProblem, SkippedFile } from "../../../shared/backups.ts";
import type { Destination } from "./destination.ts";
import { AgentFailure, PlaceFailure, Stopped } from "./problems.ts";

export interface WorkerOptions {
  readonly destination: Destination;
  readonly find: (id: string) => Promise<Agent | null>;
  readonly now: () => Date;
  // Something that the page shows changed.
  readonly onChange: () => void;
  // An agent has a full and current copy.
  readonly onCopied: (agentId: string, at: string) => void;
  // How long to wait before a place that is away is looked at again.
  readonly awayRetryMs: number;
  // The first wait after another problem. It doubles, up to 16 times.
  readonly retryMs: number;
}

export interface CopyingNow {
  readonly agent: string;
  readonly done: number;
  readonly total: number;
}

export interface AgentResult {
  readonly problem: AgentCopyProblem | null;
  readonly skipped: readonly SkippedFile[];
}

// The problems that `check` finds. The others show only while copying.
const checked = new Set<PlaceProblem>(["offline", "changed", "signed-out", "public"]);
const endWithinMs = 5_000;

export class PlaceWorker {
  readonly results = new Map<string, AgentResult>();
  problem: PlaceProblem | null = null;
  copying: CopyingNow | null = null;
  readonly #options: WorkerOptions;
  readonly #waiting = new Set<string>();
  // The agents whose copy left a file out for now. They come back later, and hold nothing up.
  readonly #later = new Set<string>();
  #running: Promise<void> | null = null;
  #retry: ReturnType<typeof setTimeout> | null = null;
  #laterTimer: ReturnType<typeof setTimeout> | null = null;
  #failures = 0;
  #held = 0;
  #current: string | null = null;
  #stop = new AbortController();
  #ended = false;

  constructor(options: WorkerOptions) {
    this.#options = options;
  }

  get waiting(): boolean {
    return this.#waiting.size > 0 || this.copying !== null;
  }

  // True from the first look at the place until the last copy ends.
  get trying(): boolean {
    return this.#running !== null;
  }

  // What the page shows of its work.
  facts(): Pick<PlaceWorker, "problem" | "copying" | "waiting" | "trying" | "results"> {
    const { problem, copying, waiting, trying, results } = this;
    return { problem, copying, waiting, trying, results };
  }

  // Asks for a copy of these agents. A place with a problem is tried at once only with `now`.
  mark(ids: Iterable<string>, now = false): void {
    for (const id of ids) this.#waiting.add(id);
    if (now) {
      this.#failures = 0;
      this.#clearRetry();
    }
    this.#start();
  }

  // The person dealt with the problem. It comes back if it is still there.
  clearProblem(): void {
    this.problem = null;
    this.#options.onChange();
  }

  // Drops an agent, also the one whose copy runs now.
  forget(id: string): void {
    if (this.#current === id) {
      this.#current = null;
      this.#stop.abort();
    }
    this.#waiting.delete(id);
    this.#later.delete(id);
    this.results.delete(id);
  }

  // Stops the copy that runs and starts no other one until `release`. A place that hangs, such as a
  // lost network folder, is not waited for: its copy ends by itself after the file it is in.
  async hold(): Promise<void> {
    this.#held += 1;
    this.#stop.abort();
    await inTime(this.#running ?? Promise.resolve(), undefined, endWithinMs);
  }

  release(): void {
    this.#held -= 1;
    this.#start();
  }

  async end(): Promise<void> {
    this.#ended = true;
    this.#stop.abort();
    this.#clearRetry();
    if (this.#laterTimer !== null) clearTimeout(this.#laterTimer);
    // One very large file, or a network folder that hangs, must not hold up the end. What it leaves
    // is a working file, which the next copy removes.
    await inTime(this.#running ?? Promise.resolve(), undefined, endWithinMs);
  }

  #dropped(): boolean {
    return this.#current === null;
  }

  #clearRetry(): void {
    if (this.#retry !== null) clearTimeout(this.#retry);
    this.#retry = null;
  }

  #start(): void {
    if (this.#running !== null || this.#retry !== null || this.#ended || this.#held > 0) return;
    if (this.#waiting.size === 0) return;
    this.#stop = new AbortController();
    this.#running = this.#work().finally(() => {
      this.#running = null;
      this.copying = null;
      this.#options.onChange();
      // An agent may have been marked while the last one ended.
      this.#start();
    });
    this.#options.onChange();
  }

  async #work(): Promise<void> {
    const { signal } = this.#stop;
    for (const id of this.#waiting) {
      if (signal.aborted) return;
      this.#current = id;
      try {
        await this.#options.destination.check();
        // The place is there again. The page must not ask for it while a long copy runs.
        if (this.problem !== null && checked.has(this.problem)) this.problem = null;
        this.#waiting.delete(id);
        await this.#copyOne(id, signal);
        this.problem = null;
        this.#failures = 0;
      } catch (error) {
        // An agent that was dropped in the middle does not come back.
        if (!this.#dropped()) this.#waiting.add(id);
        if (error instanceof Stopped || this.#stop.signal.aborted) return;
        this.#fail(error instanceof PlaceFailure ? error : new PlaceFailure("cannot-write"));
        return;
      } finally {
        this.#current = null;
      }
    }
  }

  async #copyOne(id: string, signal: AbortSignal): Promise<void> {
    const agent = await this.#options.find(id);
    if (agent === null) {
      this.forget(id);
      return;
    }
    this.copying = { agent: agent.name, done: 0, total: 0 };
    this.#options.onChange();
    try {
      await this.#options.destination.copy({
        agent,
        signal,
        onProgress: (done, total) => {
          this.copying = { agent: agent.name, done, total };
          this.#options.onChange();
        },
        onCurrent: (skipped, again = false) => {
          this.results.set(id, { problem: null, skipped });
          this.#options.onCopied(id, this.#options.now().toISOString());
          if (again || skipped.some((file) => file.reason === "busy")) this.#comeBack(id);
        },
      });
    } catch (error) {
      if (!(error instanceof AgentFailure)) throw error;
      this.results.set(id, { problem: error.reason, skipped: [] });
    } finally {
      this.copying = null;
    }
  }

  #fail(failure: PlaceFailure): void {
    this.problem = failure.reason;
    const wait =
      failure.retryAfterMs ??
      (failure.reason === "offline"
        ? this.#options.awayRetryMs
        : this.#options.retryMs * 2 ** Math.min(this.#failures, 4));
    this.#failures += 1;
    this.#retry = setTimeout(() => {
      this.#retry = null;
      this.#start();
    }, wait);
  }

  #comeBack(id: string): void {
    this.#later.add(id);
    this.#laterTimer ??= setTimeout(() => {
      this.#laterTimer = null;
      const ids = [...this.#later];
      this.#later.clear();
      this.mark(ids);
    }, this.#options.retryMs);
  }
}
