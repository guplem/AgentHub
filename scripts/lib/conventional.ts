// Conventional commit titles. The release picks its version from them.
export interface CommitText {
  readonly sha: string;
  readonly message: string;
}

export const commitTypes = [
  "feat",
  "fix",
  "perf",
  "refactor",
  "build",
  "docs",
  "test",
  "chore",
  "ci",
  "style",
  "revert",
] as const;

const title = /^(\w+)(?:\(([^()]*)\))?(!)?: (\S.*)$/;
const revert = /^Revert ".+"$/;

export function firstLine(message: string): string {
  return (message.split(/\r?\n/)[0] ?? "").trim();
}

export interface ParsedTitle {
  readonly type: string;
  readonly bang: boolean;
  readonly subject: string;
}

export function parseTitle(subject: string): ParsedTitle | null {
  const match = title.exec(subject);
  const type = match?.[1];
  if (match === null || type === undefined || !(commitTypes as readonly string[]).includes(type)) return null;
  return { type, bang: match[3] === "!", subject: (match[4] ?? "").trim() };
}

export function isConventionalTitle(subject: string): boolean {
  return revert.test(subject) || parseTitle(subject) !== null;
}

// Reads `git log --format=%h%x1f%B%x1e`.
export function parseGitLog(text: string): CommitText[] {
  return text
    .split("\u001e")
    .map((record) => record.replace(/^\s+/, ""))
    .filter((record) => record.includes("\u001f"))
    .map((record) => {
      const at = record.indexOf("\u001f");
      return { sha: record.slice(0, at).trim(), message: record.slice(at + 1).trim() };
    });
}

export function unconventionalTitles(commits: readonly CommitText[]): string[] {
  return commits
    .filter((commit) => !isConventionalTitle(firstLine(commit.message)))
    .map((commit) => `${commit.sha} ${firstLine(commit.message)}`);
}
