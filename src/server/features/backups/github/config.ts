import type { Env } from "../../../config.ts";

// The public client id of Agent Hub's own GitHub OAuth app, which must have the device flow on and
// tokens that never expire. A client id is not a secret. THE OWNER MUST PUT IT HERE: until then, the
// page says that GitHub is not ready. `AGENTHUB_GITHUB_CLIENT_ID` replaces it, to try one out.
const clientIdOfTheApp = "PUT-THE-GITHUB-CLIENT-ID-HERE";

export function githubClientId(env: Env): string | null {
  const given = env["AGENTHUB_GITHUB_CLIENT_ID"];
  const id = given === undefined || given === "" ? clientIdOfTheApp : given;
  return id.startsWith("PUT-") ? null : id;
}

// Private repositories need the whole `repo` scope: GitHub has no smaller one for this login.
export const githubScope = "repo";

// One repository for every agent: a new computer finds everything in one known place.
export const repositoryName = "agent-hub-backup";

// GitHub refuses files over 100 MB, and gets slow long before that.
export const largestFile = 50 * 1024 * 1024;
