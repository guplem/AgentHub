// The `bun build --compile` call for one release binary.
export const targets = {
  "linux-x64": "agenthub-linux-x64",
  "linux-arm64": "agenthub-linux-arm64",
  "windows-x64": "agenthub-windows-x64.exe",
  "macos-arm64": "agenthub-macos-arm64",
  "macos-x64": "agenthub-macos-x64",
} as const;

export type Target = keyof typeof targets;

export function isTarget(value: string): value is Target {
  return Object.hasOwn(targets, value);
}

// The target for a computer, such as this one.
export function hostTarget(platform: NodeJS.Platform, arch: string): string {
  const names: Partial<Record<NodeJS.Platform, string>> = { win32: "windows", darwin: "macos" };
  return `${names[platform] ?? platform}-${arch}`;
}

// An Apple chip runs only signed code. This signature needs no account ("-"). By default its
// requirement would be the hash of one build, and macOS would ask for each folder again after an
// update. So the requirement names Agent Hub.
const macIdentifier = "com.triunitystudios.agenthub";

export function signArgs(file: string): string[] {
  const requirement = `=designated => identifier "${macIdentifier}"`;
  return [
    "codesign",
    "--force",
    "--sign",
    "-",
    "--identifier",
    macIdentifier,
    "--requirements",
    requirement,
    file,
  ];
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
    `--target=bun-${input.target.replace("macos-", "darwin-")}`,
    "--define",
    `AGENTHUB_BUILD=${JSON.stringify({ version: input.version, sha: input.sha })}`,
  ];
  if (input.target === "windows-x64" && input.windowsIcon !== null) {
    args.push(`--windows-icon=${input.windowsIcon}`, "--windows-title=Agent Hub");
  }
  return [...args, "src/server/main.ts", "--outfile", `${input.outdir}/${targets[input.target]}`];
}
