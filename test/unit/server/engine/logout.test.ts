import { expect, test } from "bun:test";
import { runLogout } from "../../../../src/server/engine/logout.ts";

test("a program that does not sign out is an error, with its own words", async () => {
  const answer = (exitCode: number, stderr = ""): Promise<string> =>
    runLogout(() => Promise.resolve({ exitCode, stdout: "", stderr }), ["claude", "auth", "logout"], {}).then(
      () => "done",
      String,
    );
  expect(await answer(0)).toBe("done");
  expect(await answer(1, "One moment\nThe file is locked.\n")).toContain("The file is locked.");
  expect(await answer(143)).toContain("did not sign out");
});
