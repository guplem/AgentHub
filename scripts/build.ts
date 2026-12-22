// `bun run build [--target linux-x64]... [--version X.Y.Z] [--sha S] [--outdir dist]`: compiles
// the release binaries. With no target it builds the one for this machine.
import { mkdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { compileArgs, hostTarget, isTarget, signArgs, targets, type Target } from "./lib/build-args.ts";

const { values } = parseArgs({
  options: {
    target: { type: "string", multiple: true, default: [] },
    version: { type: "string", default: "0.0.0-local" },
    sha: { type: "string", default: "" },
    outdir: { type: "string", default: "dist" },
  },
});
const here = hostTarget(process.platform, process.arch);
const wanted = values.target.length === 0 ? [here] : values.target;
const chosen: Target[] = [];
for (const target of wanted) {
  if (!isTarget(target)) {
    console.error(`Unknown target ${target}. Use one of: ${Object.keys(targets).join(", ")}`);
    process.exit(2);
  }
  chosen.push(target);
}
mkdirSync(values.outdir, { recursive: true });
for (const target of chosen) {
  const windowsIcon = process.platform === "win32" ? "assets/icon/agenthub.ico" : null;
  if (target === "windows-x64" && windowsIcon === null) {
    console.warn(
      "Building the Windows binary off Windows: it gets no icon. The release builds it on Windows.",
    );
  }
  const args = compileArgs({
    target,
    outdir: values.outdir,
    version: values.version,
    sha: values.sha,
    windowsIcon,
  });
  const build = Bun.spawn([process.execPath, ...args], { stdio: ["ignore", "inherit", "inherit"] });
  if ((await build.exited) !== 0) process.exit(1);
  if (!target.startsWith("macos-")) continue;
  if (process.platform !== "darwin") {
    console.warn(
      "Building a Mac binary off a Mac: it keeps the signature of Bun. The release signs it on a Mac.",
    );
    continue;
  }
  const file = `${values.outdir}/${targets[target]}`;
  for (const command of [signArgs(file), ["codesign", "--verify", "--strict", file]]) {
    const signing = Bun.spawn(command, { stdio: ["ignore", "inherit", "inherit"] });
    if ((await signing.exited) !== 0) process.exit(1);
  }
}
