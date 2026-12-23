import { expect, test } from "bun:test";
import { shownPath } from "../../../../src/server/engine/words.ts";

test("a path in the folder is shown from there, also with other capitals or accents on a Mac", () => {
  const mac = { folder: "/Users/ana/Agents/Caf\u00e9", platform: "darwin" } as const;
  expect(shownPath("/users/ana/agents/cafe\u0301/memory/a.md", mac)).toBe("memory/a.md");
  expect(shownPath("/Users/ana/Agents/Gym/a.md", mac)).toBe("/Users/ana/Agents/Gym/a.md");
  const windows = { folder: "C:\\Agents\\Class", platform: "win32" } as const;
  expect(shownPath("c:/agents/class/memory/a.md", windows)).toBe("memory\\a.md");
  const linux = { folder: "/a/class", platform: "linux" } as const;
  expect(shownPath("/a/class/x.md", linux)).toBe("x.md");
  expect(shownPath("/a/class", linux)).toBe("/a/class");
});
