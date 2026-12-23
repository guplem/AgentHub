/** Asks GitHub Actions about the repository of this run. With a body, it posts. */
export async function askActions(path: string, body?: unknown): Promise<Response> {
  const { GH_TOKEN, GITHUB_REPOSITORY } = process.env;
  const answer = await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORY}/actions/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${GH_TOKEN}`, Accept: "application/vnd.github+json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status} to ${path}: ${await answer.text()}`);
  return answer;
}
