import { expect, test } from "bun:test";
import { compileArgs, hostTarget, isTarget, signArgs } from "../../../scripts/lib/build-args.ts";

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

test("a Mac program is made for its chip and keeps the release name", () => {
  const args = compileArgs({
    target: "macos-arm64",
    outdir: "dist",
    version: "1.1.0",
    sha: "",
    windowsIcon: null,
  });
  expect(args).toContain("--target=bun-darwin-arm64");
  expect(args.at(-1)).toBe("dist/agenthub-macos-arm64");
});

test("the signature of a Mac program names Agent Hub and not one build", () => {
  const command = signArgs("dist/agenthub-macos-x64");
  expect(command.slice(0, 4)).toEqual(["codesign", "--force", "--sign", "-"]);
  expect(command).toContain('=designated => identifier "com.triunitystudios.agenthub"');
  expect(command.at(-1)).toBe("dist/agenthub-macos-x64");
});

test("this computer builds its own program", () => {
  expect(hostTarget("darwin", "arm64")).toBe("macos-arm64");
  expect(hostTarget("win32", "x64")).toBe("windows-x64");
  expect(hostTarget("linux", "arm64")).toBe("linux-arm64");
});

test("unknown targets are refused", () => {
  expect(isTarget("linux-x64")).toBe(true);
  expect(isTarget("darwin-arm64")).toBe(false);
});
