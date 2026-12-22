// The build of the Mac programs runs in a workflow of its own (.github/workflows/build-macos.yml). A job that
// waits for a runner has no time limit on GitHub but a day, so a release that had it inside could wait a day.
export interface MacRun {
  readonly id: number;
  // GitHub's words: "queued", "in_progress", "completed" and some more for a run that waits.
  readonly status: string;
  readonly conclusion: string | null;
}

export interface MacRuns {
  readonly start: () => Promise<void>;
  // The run that `start` asked for, or null while GitHub does not list it.
  readonly find: () => Promise<MacRun | null>;
  readonly cancel: (id: number) => Promise<void>;
  readonly sleep: (ms: number) => Promise<void>;
  readonly now: () => number;
}

export interface MacLimits {
  // How long a Mac may take to come, and how long all of it may take.
  readonly startMs: number;
  readonly wholeMs: number;
}

const lookEveryMs = 15_000;

/** Starts the build and waits for it, but never longer than the limits. */
export async function buildOnMac(
  runs: MacRuns,
  limits: MacLimits,
): Promise<{ readonly run: number } | { readonly problem: string }> {
  const began = runs.now();
  await runs.start();
  let last: MacRun | null = null;
  for (;;) {
    // GitHub fails to answer now and then: the next look tells.
    last = await runs.find().catch(() => last);
    if (last?.status === "completed") {
      return last.conclusion === "success"
        ? { run: last.id }
        : { problem: `The Mac build ended as ${last.conclusion ?? "unknown"}.` };
    }
    const waited = runs.now() - began;
    const works = last?.status === "in_progress";
    if (waited >= (works ? limits.wholeMs : limits.startMs)) {
      if (last !== null) await runs.cancel(last.id).catch(() => undefined);
      return { problem: works ? "The Mac build took too long." : "No Mac came in time." };
    }
    await runs.sleep(lookEveryMs);
  }
}
