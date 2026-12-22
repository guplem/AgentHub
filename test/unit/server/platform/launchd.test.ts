import { expect, test } from "bun:test";
import { join } from "node:path";
import { exitCodes } from "../../../../src/server/platform/exit-codes.ts";
import {
  launchAgent,
  launchAgentPath,
  launchdExitCode,
  programPath,
} from "../../../../src/server/platform/launchd.ts";

test("the entry runs the supervisor at sign-in and starts it again only after an error", () => {
  const text = launchAgent(["/Users/ana/.local/bin/agenthub"], { PATH: "/usr/bin:/bin" }, "/Users/ana");
  expect(text).toContain("<string>/Users/ana/.local/bin/agenthub</string>\n    <string>supervise</string>");
  expect(text).toContain("<key>RunAtLoad</key>\n  <true/>");
  expect(text).toMatch(/<key>KeepAlive<\/key>\s*<dict>\s*<key>SuccessfulExit<\/key>\s*<false\/>/);
  expect(launchAgentPath("/Users/ana")).toEndWith(
    join("Library", "LaunchAgents", "com.triunitystudios.agenthub.plist"),
  );
});

test("the short PATH of a sign-in gets the folders where programs are", () => {
  const text = launchAgent(["a"], { PATH: "/usr/bin:/mine" }, "/Users/ana");
  const path = /<key>PATH<\/key>\s*<string>(.*)<\/string>/.exec(text)?.[1]?.split(":") ?? [];
  expect(path.slice(0, 2)).toEqual(["/usr/bin", "/mine"]);
  expect(path).toContain("/Users/ana/.local/bin");
  expect(path).toContain("/opt/homebrew/bin");
  expect(new Set(path).size).toBe(path.length);
});

test("a start with no LaunchAgent finds the same programs", () => {
  const path = programPath("/usr/bin:/bin", "/Users/ana").split(":");
  expect(path).toContain("/opt/homebrew/bin");
  expect(path[0]).toBe("/usr/bin");
});

test("a value with special characters stays one value", () => {
  const text = launchAgent(
    ["/a & <b>/agenthub"],
    { AGENTHUB_LANG: "ca", XDG_CONFIG_HOME: "/c&d" },
    "/Users/ana",
  );
  expect(text).toContain("<string>/a &amp; &lt;b&gt;/agenthub</string>");
  expect(text).toContain("<string>/c&amp;d</string>");
  expect(text).toContain("<key>AGENTHUB_LANG</key>");
});

test("launchd starts it again after an update or a crash, and never after what a start cannot fix", () => {
  expect(launchdExitCode(exitCodes.restart)).not.toBe(0);
  expect(launchdExitCode(exitCodes.crash)).not.toBe(0);
  for (const code of [exitCodes.clean, exitCodes.badConfig, exitCodes.secondInstance, exitCodes.portTaken])
    expect(launchdExitCode(code)).toBe(0);
});
