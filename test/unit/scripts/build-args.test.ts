import { expect, test } from "bun:test";
import { compileArgs, isTarget } from "../../../scripts/lib/build-args.ts";

test("a binary carries its version and gets its release name", () => {
  const args = compileArgs({
    target: "linux-arm64",
    outdir: "dist",
    version: "0.2.0",
    sha: "abc",
    windowsIcon: null,
  });
  expect(args).toContain("--target=bun-linux-arm64");
  expect(args).toContain('AGENTHUB_BUILD={"version":"0.2.0","sha":"abc"}');
  expect(args.at(-1)).toBe("dist/agenthub-linux-arm64");
});

test("only the Windows binary gets the icon", () => {
  const windows = compileArgs({
    target: "windows-x64",
    outdir: "dist",
    version: "1.0.0",
    sha: "",
    windowsIcon: "a.ico",
  });
  expect(windows).toContain("--windows-icon=a.ico");
  expect(windows.at(-1)).toBe("dist/agenthub-windows-x64.exe");
  const linux = compileArgs({
    target: "linux-x64",
    outdir: "dist",
    version: "1.0.0",
    sha: "",
    windowsIcon: "a.ico",
  });
  expect(linux.some((arg) => arg.startsWith("--windows-icon"))).toBe(false);
});

test("unknown targets are refused", () => {
  expect(isTarget("linux-x64")).toBe(true);
  expect(isTarget("darwin-arm64")).toBe(false);
});
