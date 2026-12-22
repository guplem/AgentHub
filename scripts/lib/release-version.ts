// The next release version, from the conventional commit titles since the last `v*` tag:
// `feat` raises the minor, `!` or a `BREAKING CHANGE:` footer the major, `fix`, `perf`,
// `refactor` and `build` the patch. A revert (`Revert "<title>"` or `revert: <title>`) raises the
// patch when the title it reverts releases something. Any other type releases nothing.
import { isNewerVersion } from "../../src/server/platform/version-order.ts";
import { firstLine, parseTitle, type CommitText } from "./conventional.ts";

export type Bump = "major" | "minor" | "patch";

export const firstVersion = "0.1.0";

const patchTypes = new Set(["fix", "perf", "refactor", "build"]);
const breakingFooter = /^BREAKING[ -]CHANGE:/m;
const versionTag = /^v(\d+)\.(\d+)\.(\d+)$/;

export function bumpOf(commit: CommitText): Bump | null {
  const subject = firstLine(commit.message);
  const body = commit.message.split(/\r?\n/).slice(1).join("\n");
  const reverted = /^Revert "(.+)"$/.exec(subject)?.[1];
  if (reverted !== undefined) return bumpOf({ sha: commit.sha, message: reverted }) === null ? null : "patch";
  const title = parseTitle(subject);
  if (title === null) return null;
  if (title.type === "revert") {
    return bumpOf({ sha: commit.sha, message: title.subject }) === null ? null : "patch";
  }
  if (title.bang || breakingFooter.test(body)) return "major";
  if (title.type === "feat") return "minor";
  return patchTypes.has(title.type) ? "patch" : null;
}

function parts(version: string): [number, number, number] {
  const [major = 0, minor = 0, patch = 0] = version.split(".").map(Number);
  return [major, minor, patch];
}

export function latestVersionTag(tags: readonly string[]): string | null {
  let best: [number, number, number] | null = null;
  for (const tag of tags) {
    const match = versionTag.exec(tag.trim());
    if (match === null) continue;
    const version: [number, number, number] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (
      best === null ||
      version[0] > best[0] ||
      (version[0] === best[0] && (version[1] > best[1] || (version[1] === best[1] && version[2] > best[2])))
    ) {
      best = version;
    }
  }
  return best === null ? null : best.join(".");
}

// `floor` is the version of `package.json`: the owner raises it by hand to jump ahead, such as from
// 0.8.0 to 1.0.0. It wins when it is above the version that the titles pick.
export function nextVersion(
  last: string | null,
  commits: readonly CommitText[],
  floor = firstVersion,
): string | null {
  const picked = pickedByTitles(last, commits);
  return picked !== null && isNewerVersion(floor, picked) ? floor : picked;
}

function pickedByTitles(last: string | null, commits: readonly CommitText[]): string | null {
  const bumps = new Set(commits.map(bumpOf).filter((bump) => bump !== null));
  if (bumps.size === 0) return null;
  if (last === null) return firstVersion;
  const [major, minor, patch] = parts(last);
  if (bumps.has("major")) return `${String(major + 1)}.0.0`;
  if (bumps.has("minor")) return `${String(major)}.${String(minor + 1)}.0`;
  return `${String(major)}.${String(minor)}.${String(patch + 1)}`;
}

function line(commit: CommitText): string {
  const subject = parseTitle(firstLine(commit.message))?.subject ?? firstLine(commit.message);
  return `- ${subject.replace(/</g, "&lt;")} (${commit.sha})`;
}

export function releaseNotes(commits: readonly CommitText[]): string {
  const sections: [string, Bump][] = [
    ["Breaking changes", "major"],
    ["Features", "minor"],
    ["Fixes", "patch"],
  ];
  const parts = sections.flatMap(([title, bump]) => {
    const lines = commits.filter((commit) => bumpOf(commit) === bump).map(line);
    return lines.length === 0 ? [] : [`## ${title}\n\n${lines.join("\n")}\n`];
  });
  return parts.length === 0 ? "No listed changes.\n" : parts.join("\n");
}
