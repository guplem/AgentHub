import packageJson from "../../../package.json";

export interface BuildInfo {
  readonly version: string;
  readonly sha: string;
}

// `scripts/build.ts` defines AGENTHUB_BUILD in a compiled binary. A run from the source has none.
declare const AGENTHUB_BUILD: BuildInfo | undefined;

export function buildInfo(): BuildInfo {
  return typeof AGENTHUB_BUILD === "undefined"
    ? { version: `${packageJson.version}-dev`, sha: "" }
    : AGENTHUB_BUILD;
}
