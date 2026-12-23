// `bun scripts/watch-macs.ts --commit <sha>` watches the run of .github/workflows/macs.yml for that commit, and
// `--run <id>` the jobs on a Mac of that run. It fails only when a Mac ran a job and the job did not pass.
import { z } from "zod";
import { askActions } from "./lib/actions-api.ts";
import { watchMacs, type MacJob } from "./lib/mac-watch.ts";

const [option, value] = process.argv.slice(2);
if ((option !== "--commit" && option !== "--run") || !value || !process.env["GH_TOKEN"]) {
  console.error(
    "Usage: bun scripts/watch-macs.ts --commit <sha> | --run <id>, in GitHub Actions with GH_TOKEN",
  );
  process.exit(2);
}

const Runs = z.object({ workflow_runs: z.array(z.object({ id: z.number() })) });
const Run = z.object({ status: z.string(), conclusion: z.string().nullable() });
const Jobs = z.object({
  jobs: z.array(
    z.object({
      name: z.string(),
      status: z.string(),
      conclusion: z.string().nullable(),
      steps: z.array(z.unknown()).optional(),
    }),
  ),
});

let run = option === "--run" ? value : null;
async function find(): Promise<readonly MacJob[] | null> {
  if (run === null) {
    // The newest run comes first.
    const list = await askActions(`workflows/macs.yml/runs?event=pull_request&head_sha=${value}&per_page=1`);
    const id = Runs.parse(await list.json()).workflow_runs[0]?.id;
    if (id === undefined) return null;
    run = String(id);
  }
  const { jobs } = Jobs.parse(await (await askActions(`runs/${run}/jobs?per_page=50`)).json());
  if (jobs.length === 0) {
    // A workflow file with a mistake ends at once, with no job at all.
    const { status, conclusion } = Run.parse(await (await askActions(`runs/${run}`)).json());
    if (status === "completed") return [{ name: "The run for macOS", status, conclusion, started: true }];
  }
  return jobs
    .filter((job) => job.name.includes("macos"))
    .map(({ steps, ...job }) => ({
      ...job,
      started: job.status === "in_progress" || (steps ?? []).length > 0,
    }));
}

const verdict = await watchMacs(
  {
    find,
    cancel: async () => {
      if (run !== null) await askActions(`runs/${run}/cancel`, {});
    },
    sleep: Bun.sleep,
    now: Date.now,
  },
  { startMs: 5 * 60_000, wholeMs: 18 * 60_000 },
);
if (!verdict.passed) {
  console.log(`::error title=Mac::${verdict.problem}`);
  process.exit(1);
}
if (verdict.missing.length === 0) console.log("Every Mac passed.");
else
  console.log(
    `::warning title=No Mac came::Not checked on a Mac: ${verdict.missing.join(", ")}. To check it, run its workflow again.`,
  );
