// Whether a release run may publish its version. A stale run, such as a re-run of an old commit
// after a newer release, must never publish an older build as the latest.
import { latestVersionTag } from "./release-version.ts";

export type PublishDecision =
  { readonly publish: true } | { readonly publish: false; readonly reason: string };

function newer(a: string, b: string): boolean {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
}

export function publishDecision(
  version: string,
  tags: readonly string[],
  // True when this run's commit comes after the commit of the given tag.
  buildsOn: (tag: string) => boolean,
): PublishDecision {
  const latest = latestVersionTag(tags);
  if (latest === null) return { publish: true };
  if (!newer(version, latest)) {
    return { publish: false, reason: `v${latest} is already out, so v${version} would not be the newest.` };
  }
  if (!buildsOn(`v${latest}`)) {
    return {
      publish: false,
      reason: `This commit does not include v${latest}, so it is older than the latest release.`,
    };
  }
  return { publish: true };
}
