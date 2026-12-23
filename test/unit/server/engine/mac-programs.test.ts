// Where the programs of the AIs are on a Mac. Agent Hub starts there with a short PATH.
import { expect, test } from "bun:test";
import { locateClaude } from "../../../../src/server/engine/claude-code/program.ts";
import { locateProgram, type ProgramPlaces } from "../../../../src/server/engine/installer.ts";
import { answerPi } from "../../../../src/server/engine/pi/install-mac.ts";
import { locatePi } from "../../../../src/server/engine/pi/program.ts";

const places = (path: string, platform: NodeJS.Platform = "darwin"): ProgramPlaces => ({
  platform,
  homeFolder: "/Users/ana",
  environment: {},
  which: () => null,
  exists: (each: string) => each === path,
});

test("a program is found where its installer or Homebrew puts it", () => {
  for (const folder of ["/Users/ana/.local/bin", "/opt/homebrew/bin", "/usr/local/bin"]) {
    expect(locateClaude(places(`${folder}/claude`))).toBe(`${folder}/claude`);
    expect(locatePi(places(`${folder}/pi`))).toBe(`${folder}/pi`);
    for (const name of ["codex", "agy"])
      expect(locateProgram(places(`${folder}/${name}`), name, [])).toBe(`${folder}/${name}`);
  }
  expect(locateClaude(places("/opt/homebrew/bin/claude", "linux"))).toBeNull();
});

// The installer of Pi asks in a terminal, and ends without one when the Mac has no Node.js.
test("the questions of the Pi installer get the answers of a person who wants Pi", () => {
  expect(
    answerPi("Pi needs Node.js 22.19.0 or newer and npm. Install them now with standalone Node.js? [Y/n] "),
  ).toBe("y\r");
  expect(answerPi("Choose an action:\r\n\r\n  y    Install Pi (default)\r\n  n    Do nothing\r\n")).toBe("y");
  expect(answerPi("Add /Users/ana/.pi/agent/bin to your PATH in ~/.zshrc now? [Y/n] ")).toBe("n\r");
  expect(answerPi("Start pi now? [Y/n] ")).toBe("n\r");
  expect(answerPi("Downloading Node.js")).toBeNull();
});
