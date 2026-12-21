// The `bun build --compile` call for one release binary.
export const targets = {
  "linux-x64": "agenthub-linux-x64",
  "linux-arm64": "agenthub-linux-arm64",
  "windows-x64": "agenthub-windows-x64.exe",
} as const;

export type Target = keyof typeof targets;

export function isTarget(value: string): value is Target {
  return Object.hasOwn(targets, value);
}

export interface BuildInput {
  readonly target: Target;
  readonly outdir: string;
  readonly version: string;
  readonly sha: string;
  // Bun sets the executable icon only when it builds on Windows.
  readonly windowsIcon: string | null;
}

export function compileArgs(input: BuildInput): string[] {
  const args = [
    "build",
    "--compile",
    "--minify",
    `--target=bun-${input.target}`,
    "--define",
    `AGENTHUB_BUILD=${JSON.stringify({ version: input.version, sha: input.sha })}`,
  ];
  if (input.target === "windows-x64" && input.windowsIcon !== null) {
    args.push(`--windows-icon=${input.windowsIcon}`, "--windows-title=Agent Hub");
  }
  return [...args, "src/server/main.ts", "--outfile", `${input.outdir}/${targets[input.target]}`];
}
