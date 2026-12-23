// `bun scripts/build-on-mac.ts <version> <sha>`: starts .github/workflows/build-macos.yml, waits for it a limited
// time, and sets `run=<id>` in GITHUB_OUTPUT. It fails when there are no Mac programs in time.
import { appendFileSync } from "node:fs";
import { z } from "zod";
import { buildOnMac } from "./lib/mac-build.ts";

const [version, sha] = process.argv.slice(2);
const { GH_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_OUTPUT } = process.env;
if (version === undefined || sha === undefined || !GH_TOKEN || !GITHUB_REPOSITORY || !GITHUB_OUTPUT) {
  console.error("Usage: bun scripts/build-on-mac.ts <version> <sha>, in GitHub Actions with GH_TOKEN");
  process.exit(2);
}

const Runs = z.object({
  workflow_runs: z.array(
    z.object({
      id: z.number(),
      display_title: z.string(),
      status: z.string(),
      conclusion: z.string().nullable(),
    }),
  ),
});

async function ask(path: string, body?: unknown): Promise<Response> {
  const answer = await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORY}/actions/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${GH_TOKEN}`, Accept: "application/vnd.github+json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status} to ${path}: ${await answer.text()}`);
  return answer;
}

// The title of the run (`run-name` of the workflow) tells which release asked for it.
const release = `${GITHUB_RUN_ID ?? "by-hand"}-${GITHUB_RUN_ATTEMPT ?? "1"}`;
const workflow = "workflows/build-macos.yml";
const result = await buildOnMac(
  {
    start: async () => {
      await ask(`${workflow}/dispatches`, { ref: "main", inputs: { version, sha, release } });
    },
    find: async () => {
      const list = Runs.parse(
        await (await ask(`${workflow}/runs?event=workflow_dispatch&per_page=30`)).json(),
      );
      return (
        list.workflow_runs.find((run) => run.display_title.endsWith(` for release run ${release}`)) ?? null
      );
    },
    cancel: async (id) => {
      await ask(`runs/${id}/cancel`, {});
    },
    sleep: Bun.sleep,
    now: Date.now,
  },
  { startMs: 6 * 60_000, wholeMs: 20 * 60_000 },
);
if ("problem" in result) {
  console.error(result.problem);
  process.exit(1);
}
appendFileSync(GITHUB_OUTPUT, `run=${result.run}\n`);
