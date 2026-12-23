// GitHub often has no free Mac, and a job that waits for one has no time limit of its own. So the jobs on a Mac
// run in a workflow of their own, and a job on Linux watches them: a Mac that does not come holds nothing back.
export interface MacJob {
  readonly name: string;
  // GitHub's words: "queued", "in_progress", "completed" and some more for a job that waits.
  readonly status: string;
  readonly conclusion: string | null;
  // False while no Mac took the job.
  readonly started: boolean;
}

export interface MacJobs {
  // Null while GitHub does not list the run.
  readonly find: () => Promise<readonly MacJob[] | null>;
  // Ends the run, with every job that still waits.
  readonly cancel: () => Promise<void>;
  readonly sleep: (ms: number) => Promise<void>;
  readonly now: () => number;
}

export interface WatchLimits {
  // How long a Mac may take to come, and how long all of it may take.
  readonly startMs: number;
  readonly wholeMs: number;
}

export type MacVerdict =
  | { readonly passed: true; readonly missing: readonly string[] }
  | { readonly passed: false; readonly problem: string };

const lookEveryMs = 15_000;

const neverCame = (job: MacJob): boolean =>
  !job.started && (job.status !== "completed" || job.conclusion === "cancelled");

/** Waits for the jobs on a Mac. Only one that ran and did not pass is a problem. */
export async function watchMacs(github: MacJobs, limits: WatchLimits): Promise<MacVerdict> {
  const began = github.now();
  let jobs: readonly MacJob[] | null = null;
  let inTime: ReadonlySet<string> | null = null;
  for (;;) {
    // GitHub fails to answer now and then: the next look tells.
    jobs = await github.find().catch(() => jobs);
    const all = jobs ?? [];
    const over = all.filter((job) => job.status === "completed");
    const bad = over.find((job) => job.conclusion !== "success" && !neverCame(job));
    if (bad !== undefined)
      return { passed: false, problem: `${bad.name} ended as ${String(bad.conclusion)}.` };
    const missing = all.filter(neverCame).map((job) => job.name);
    if (all.length > 0 && over.length === all.length) return { passed: true, missing };

    const waited = github.now() - began;
    if (waited >= limits.startMs) {
      // From here on, only the jobs that a Mac took in time count. One that a Mac takes later may just end.
      inTime ??= new Set(all.filter((job) => job.started).map((job) => job.name));
      const working = all.find((job) => inTime?.has(job.name) === true && job.status !== "completed");
      if (working === undefined) {
        await github.cancel().catch(() => undefined);
        const late = all.filter((job) => job.status !== "completed" || neverCame(job)).map((job) => job.name);
        return { passed: true, missing: all.length === 0 ? ["every Mac"] : late };
      }
      if (waited >= limits.wholeMs) return { passed: false, problem: `${working.name} took too long.` };
    }
    await github.sleep(lookEveryMs);
  }
}
